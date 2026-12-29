import { Task, TaskDependency } from "./types";

/** Dependency engine: finish-to-start. Edge task -> dependsOn means task is
 *  blocked until dependsOn is completed. */
export function wouldCycle(deps: TaskDependency[], taskId: string, dependsOnId: string): boolean {
  if (taskId === dependsOnId) return true;
  // Adding task->dependsOn creates a cycle iff dependsOn already (transitively) depends on task.
  const adj = new Map<string, string[]>();
  for (const d of deps) adj.set(d.taskId, [...(adj.get(d.taskId) || []), d.dependsOnId]);
  const seen = new Set<string>();
  const stack = [dependsOnId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(adj.get(cur) || []));
  }
  return false;
}
export function prerequisites(deps: TaskDependency[], taskId: string): string[] {
  return deps.filter((d) => d.taskId === taskId).map((d) => d.dependsOnId);
}
export function downstream(deps: TaskDependency[], taskId: string): string[] {
  const rev = new Map<string, string[]>();
  for (const d of deps) rev.set(d.dependsOnId, [...(rev.get(d.dependsOnId) || []), d.taskId]);
  const out: string[] = [];
  const seen = new Set<string>([taskId]);
  const stack = [...(rev.get(taskId) || [])];
  while (stack.length) {
    const cur = stack.pop()!;
    if (seen.has(cur)) continue;
    seen.add(cur); out.push(cur);
    stack.push(...(rev.get(cur) || []));
  }
  return out;
}
export function isBlocked(task: Task, tasks: Task[], deps: TaskDependency[]): boolean {
  if (task.status === "completed") return false;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return prerequisites(deps, task.id).some((pid) => byId.get(pid)?.status !== "completed");
}
export function blockedBy(task: Task, tasks: Task[], deps: TaskDependency[]): Task[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return prerequisites(deps, task.id)
    .map((pid) => byId.get(pid))
    .filter((t): t is Task => !!t && t.status !== "completed");
}
/** Longest dependency chain ending anywhere (critical prerequisite path length per task). */
export function criticalPath(tasks: Task[], deps: TaskDependency[]): { taskIds: string[]; length: number } {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const memo = new Map<string, string[]>();
  const chain = (tid: string, guard: Set<string>): string[] => {
    if (memo.has(tid)) return memo.get(tid)!;
    if (guard.has(tid)) return [tid];
    guard.add(tid);
    let best: string[] = [];
    for (const pid of prerequisites(deps, tid)) {
      if (!byId.has(pid)) continue;
      const c = chain(pid, guard);
      if (c.length > best.length) best = c;
    }
    const result = [...best, tid];
    memo.set(tid, result);
    return result;
  };
  let best: string[] = [];
  for (const t of tasks) {
    const c = chain(t.id, new Set());
    if (c.length > best.length) best = c;
  }
  return { taskIds: best, length: best.length };
}
export function topoOrder(tasks: Task[], deps: TaskDependency[]): Task[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const visited = new Set<string>();
  const out: Task[] = [];
  const visit = (t: Task, guard: Set<string>) => {
    if (visited.has(t.id) || guard.has(t.id)) return;
    guard.add(t.id);
    for (const pid of prerequisites(deps, t.id)) {
      const p = byId.get(pid);
      if (p) visit(p, guard);
    }
    visited.add(t.id);
    out.push(t);
  };
  [...tasks].sort((a, b) => a.order - b.order).forEach((t) => visit(t, new Set()));
  return out;
}

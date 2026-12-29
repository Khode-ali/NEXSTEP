import { describe, expect, it } from "vitest";
import { computeProgress, daysBetween, isOverdue } from "@/lib/progress";
import { blockedBy, criticalPath, downstream, isBlocked, wouldCycle } from "@/lib/deps";
import { deterministicPlan, validatePlan } from "@/lib/planner";
import { realityCheck, roadmapAnalysis } from "@/lib/reality";
import { ENTITLEMENTS } from "@/lib/entitlements";
import type { Deliverable, Milestone, Project, Task, TaskDependency } from "@/lib/types";

const task = (id: string, status: Task["status"], extra: Partial<Task> = {}): Task => ({
  id, projectId: "p1", title: `Task ${id}`, description: "", status, priority: "medium",
  actualMinutes: 0, labels: [], subtasks: [], order: 0, createdBy: "u1",
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", ...extra,
});
const dep = (taskId: string, dependsOnId: string): TaskDependency => ({
  id: `${taskId}-${dependsOnId}`, projectId: "p1", taskId, dependsOnId, createdAt: "",
});
const milestone = (id: string, status: Milestone["status"], extra: Partial<Milestone> = {}): Milestone => ({
  id, projectId: "p1", title: `M ${id}`, description: "", status, weight: 1, order: 0, createdAt: "", ...extra,
});
const deliverable = (id: string, state: Deliverable["state"]): Deliverable => ({
  id, projectId: "p1", title: `D ${id}`, description: "", type: "document", state,
  createdAt: "", updatedAt: "",
});
const project: Project = {
  id: "p1", ownerId: "u1", title: "P", description: "", category: "software", status: "active",
  priority: "high", color: "#7C8CFF", tags: [], targetDate: "2026-02-01",
  createdAt: "", updatedAt: "",
};

describe("weighted progress", () => {
  it("weights by priority and keeps components distinct", () => {
    const tasks = [task("a", "completed", { priority: "urgent" }), task("b", "todo", { priority: "low" })];
    const p = computeProgress(tasks, [milestone("m1", "completed"), milestone("m2", "pending")],
      [deliverable("d1", "accepted"), deliverable("d2", "submitted")]);
    expect(p.taskPercent).toBe(83); // 5/(5+1)
    expect(p.milestonePercent).toBe(50);
    expect(p.deliverablePercent).toBe(50);
    expect(p.overall).toBe(Math.round(83 * 0.5 + 50 * 0.25 + 50 * 0.25));
  });
  it("renormalizes when a component is empty and handles no data", () => {
    expect(computeProgress([task("a", "completed")], [], []).overall).toBe(100);
    expect(computeProgress([], [], []).overall).toBe(0);
    expect(computeProgress([], [], []).taskPercent).toBeNull();
  });
});

describe("dependency engine", () => {
  const tasks = [task("a", "todo"), task("b", "todo"), task("c", "completed")];
  const deps = [dep("b", "a"), dep("a", "c")];
  it("detects blocked and blockers", () => {
    expect(isBlocked(tasks[1], tasks, deps)).toBe(true);
    expect(blockedBy(tasks[1], tasks, deps).map((t) => t.id)).toEqual(["a"]);
    expect(isBlocked(tasks[0], tasks, deps)).toBe(false); // prerequisite c completed
  });
  it("prevents cycles including self and transitive", () => {
    expect(wouldCycle(deps, "a", "a")).toBe(true);
    expect(wouldCycle(deps, "c", "b")).toBe(true); // b->a->c, adding c->b cycles
    expect(wouldCycle(deps, "b", "c")).toBe(false);
  });
  it("computes downstream impact and critical path", () => {
    expect(downstream(deps, "c").sort()).toEqual(["a", "b"]);
    expect(criticalPath(tasks, deps)).toEqual({ taskIds: ["c", "a", "b"], length: 3 });
  });
});

describe("deterministic planner", () => {
  it("produces a valid, deduplicated, acyclic plan with deliverables", () => {
    const plan = deterministicPlan({ goal: "Build and launch a full-stack AI app", category: "software", horizon: "3m", hoursPerWeek: 10 });
    const tasks = plan.phases.flatMap((p) => p.milestones.flatMap((m) => m.tasks));
    expect(tasks.length).toBeGreaterThanOrEqual(8);
    expect(new Set(tasks.map((t) => t.title)).size).toBe(tasks.length);
    expect(tasks.every((t) => t.acceptanceCriteria.length > 0)).toBe(true);
    expect(tasks.some((t) => t.deliverable)).toBe(true);
    expect(plan.assumptions.join(" ")).toMatch(/estimate/i);
  });
  it("asks for missing information when inputs are thin", () => {
    const plan = deterministicPlan({ goal: "Get fit", category: "personal", horizon: "none" });
    expect(plan.missingInfo.length).toBeGreaterThan(0);
  });
  it("validatePlan rejects duplicates and cycles (AI output validation)", () => {
    const base = deterministicPlan({ goal: "Learn piano well this year", category: "creative", horizon: "1y" });
    const dup = structuredClone(base);
    dup.phases[0].milestones[0].tasks[1].title = dup.phases[0].milestones[0].tasks[0].title;
    expect(() => validatePlan(dup)).toThrow(/Duplicate/);
    const cyc = structuredClone(base);
    const first = cyc.phases[0].milestones[0].tasks[0];
    const last = cyc.phases.at(-1)!.milestones.at(-1)!.tasks.at(-1)!;
    first.dependsOnKeys = [last.key];
    expect(() => validatePlan(cyc)).toThrow(/circular/i);
    expect(() => validatePlan({ nope: true })).toThrow();
  });
});

describe("reality check + roadmap analysis", () => {
  const today = new Date("2026-01-15T12:00:00Z");
  it("grounds insights in real numbers: overdue, blocked, proof gaps", () => {
    const tasks = [
      task("a", "todo", { title: "Design", dueDate: "2026-01-10" }),
      task("b", "todo", { title: "Build", dueDate: "2026-01-20", milestoneId: "m1" }),
    ];
    const rc = realityCheck(project, tasks,
      [milestone("m0", "completed"), milestone("m1", "pending", { dueDate: "2026-01-18" })],
      [deliverable("d1", "not_submitted")], [dep("b", "a")], today);
    const text = rc.insights.map((i) => `${i.title} ${i.detail}`).join(" | ");
    expect(text).toMatch(/overdue/);
    expect(text).toMatch(/blocked/);
    expect(text).toMatch(/no accepted deliverable/);
    expect(rc.nextActions[0].title).toBe("Design"); // unblocked prerequisite first
  });
  it("roadmap analysis quantifies slippage", () => {
    const tasks = [task("a", "todo", { dueDate: "2026-01-10" }), task("b", "completed", { dueDate: "2026-01-12" })];
    const ra = roadmapAnalysis(project, tasks, [], today);
    expect(ra.overdueCount).toBe(1);
    expect(ra.slipDays).toBe(5);
    expect(ra.realistic).toBe(false);
    expect(ra.suggestedShiftDays).toBe(5);
  });
});

describe("dates + entitlements", () => {
  it("date logic", () => {
    expect(isOverdue("2026-01-01", false, new Date("2026-01-02T00:00:00Z"))).toBe(true);
    expect(isOverdue("2026-01-01", true, new Date("2026-01-02T00:00:00Z"))).toBe(false);
    expect(daysBetween("2026-01-01", "2026-01-11")).toBe(10);
  });
  it("plan limits are ordered", () => {
    expect(ENTITLEMENTS.free.maxActiveProjects).toBeLessThan(ENTITLEMENTS.pro.maxActiveProjects);
    expect(ENTITLEMENTS.pro.maxFileMB).toBeLessThan(ENTITLEMENTS.team.maxFileMB);
  });
});

import fs from "fs";
import path from "path";
import { loadDB, saveDB, id, now, shortCode, uploadsDir } from "./store";
import { ApiError, bad, forbidden, notFound, rateLimit } from "./auth";
import { canAdmin, canWrite, getProject, projectRole, requireWrite, visibleProjects, visibleWorkspaceIds, workspaceRole } from "./permissions";
import { blockedBy, downstream, isBlocked, wouldCycle } from "./deps";
import { computeProgress, isOverdue } from "./progress";
import { realityCheck, roadmapAnalysis } from "./reality";
import { Plan, deterministicPlan, validatePlan } from "./planner";
import { aiChat, aiDecompose, aiReviewDeliverable, aiStatus } from "./ai";
import { ENTITLEMENTS } from "./entitlements";
import * as analytics from "./analytics";
import {
  Category, DB, Deliverable, Milestone, Phase, Priority, Project, RoadmapSnapshot,
  Task, TaskStatus, User,
} from "./types";

export function audit(actorId: string | undefined, action: string, resource?: string) {
  loadDB().auditLogs.push({ id: id(), actorId, action, resource, createdAt: now() });
}
export function activity(actorId: string, type: string, title: string, opts: { projectId?: string; workspaceId?: string; resourceType?: string; resourceId?: string } = {}) {
  loadDB().activityEvents.push({ id: id(), actorId, type, title, ...opts, createdAt: now() });
}
export function notify(userId: string, type: string, title: string, body: string, link?: string, dedupeKey?: string) {
  const db = loadDB();
  if (dedupeKey && db.notifications.some((n) => n.userId === userId && n.dedupeKey === dedupeKey)) return;
  db.notifications.push({ id: id(), userId, type, title, body, link, read: false, dedupeKey, createdAt: now() });
}
const userName = (db: DB, uid?: string) => db.users.find((u) => u.id === uid)?.name || "Unknown";
export function projectBundle(db: DB, p: Project) {
  const tasks = db.tasks.filter((t) => t.projectId === p.id);
  const milestones = db.milestones.filter((m) => m.projectId === p.id);
  const deliverables = db.deliverables.filter((d) => d.projectId === p.id);
  return { ...p, progress: computeProgress(tasks, milestones, deliverables), taskCount: tasks.length, ownerName: userName(db, p.ownerId) };
}
function snapshot(db: DB, p: Project): RoadmapSnapshot {
  return {
    phases: db.phases.filter((x) => x.projectId === p.id).map((x) => ({ id: x.id, title: x.title, order: x.order })),
    milestones: db.milestones.filter((x) => x.projectId === p.id).map((x) => ({ id: x.id, title: x.title, dueDate: x.dueDate, status: x.status })),
    tasks: db.tasks.filter((x) => x.projectId === p.id).map((x) => ({ id: x.id, title: x.title, status: x.status, dueDate: x.dueDate, priority: x.priority })),
    targetDate: p.targetDate,
  };
}
async function recordRoadmapVersion(db: DB, p: Project, authorId: string, label: string, change: string) {
  const v = { id: id(), projectId: p.id, label, authorId, snapshot: snapshot(db, p), createdAt: now() };
  db.roadmapVersions.push(v);
  db.roadmapChanges.push({ id: id(), projectId: p.id, versionId: v.id, description: change, createdAt: now() });
  return v;
}

// ---------- Projects ----------
export async function createProject(user: User, input: {
  title: string; description?: string; category?: Category; priority?: Priority;
  workspaceId?: string; color?: string; tags?: string[]; startDate?: string; targetDate?: string;
}) {
  const db = loadDB();
  if (input.workspaceId) {
    const role = workspaceRole(db, input.workspaceId, user.id);
    if (!role) throw notFound("Workspace not found");
    if (!canWrite(role)) throw forbidden("Viewers cannot create projects in this workspace");
  }
  const active = db.projects.filter((p) => p.ownerId === user.id && p.status === "active").length;
  const limit = ENTITLEMENTS[user.plan].maxActiveProjects;
  if (active >= limit) throw new ApiError(403, `Active project limit reached for the ${user.plan} plan (${limit}). Archive a project or upgrade.`);
  const p: Project = {
    id: id(), ownerId: user.id, workspaceId: input.workspaceId, title: input.title.trim(),
    description: input.description || "", category: input.category || "other",
    status: "active", priority: input.priority || "medium", color: input.color || "#7C8CFF",
    tags: input.tags || [], startDate: input.startDate, targetDate: input.targetDate,
    createdAt: now(), updatedAt: now(),
  };
  db.projects.push(p);
  activity(user.id, "project_created", `Created project "${p.title}"`, { projectId: p.id, workspaceId: p.workspaceId });
  audit(user.id, "project.create", p.id);
  await recordRoadmapVersion(db, p, user.id, "Initial roadmap", "Project created");
  await saveDB();
  return projectBundle(db, p);
}
export function listProjects(user: User) {
  const db = loadDB();
  return visibleProjects(db, user.id).map((p) => ({ ...projectBundle(db, p), role: projectRole(db, p, user.id) }));
}
export function projectDetail(user: User, projectId: string) {
  const db = loadDB();
  const { project, role } = getProject(db, projectId, user);
  const tasks = db.tasks.filter((t) => t.projectId === projectId).sort((a, b) => a.order - b.order);
  const deps = db.taskDependencies.filter((d) => d.projectId === projectId);
  const milestones = db.milestones.filter((m) => m.projectId === projectId).sort((a, b) => a.order - b.order);
  const deliverables = db.deliverables.filter((d) => d.projectId === projectId);
  const members = collectProjectMembers(db, project);
  return {
    project: projectBundle(db, project), role, members,
    phases: db.phases.filter((x) => x.projectId === projectId).sort((a, b) => a.order - b.order),
    milestones, tasks: tasks.map((t) => serializeTask(db, t, tasks, deps)),
    dependencies: deps, deliverables,
    comments: db.comments.filter((c) => c.projectId === projectId).map((c) => ({ ...c, authorName: userName(db, c.authorId) })),
    reality: realityCheck(project, tasks, milestones, deliverables, deps),
    roadmap: roadmapAnalysis(project, tasks, milestones),
  };
}
export function collectProjectMembers(db: DB, project: Project) {
  const ids = new Map<string, string>();
  ids.set(project.ownerId, "owner");
  for (const m of db.projectMembers.filter((x) => x.projectId === project.id)) ids.set(m.userId, m.role);
  if (project.workspaceId)
    for (const m of db.workspaceMembers.filter((x) => x.workspaceId === project.workspaceId))
      if (!ids.has(m.userId)) ids.set(m.userId, m.role);
  return [...ids.entries()].map(([uid, role]) => {
    const u = db.users.find((x) => x.id === uid);
    return { userId: uid, name: u?.name || "Unknown", email: u?.email || "", role };
  });
}
export function serializeTask(db: DB, t: Task, siblings: Task[], deps = db.taskDependencies.filter((d) => d.projectId === t.projectId)) {
  return {
    ...t,
    assigneeName: t.assigneeId ? userName(db, t.assigneeId) : undefined,
    blocked: isBlocked(t, siblings, deps),
    blockedBy: blockedBy(t, siblings, deps).map((b) => ({ id: b.id, title: b.title })),
    downstreamCount: downstream(deps, t.id).length,
    overdue: isOverdue(t.dueDate, t.status === "completed"),
    dependsOn: deps.filter((d) => d.taskId === t.id).map((d) => d.dependsOnId),
  };
}
export async function updateProject(user: User, projectId: string, patch: Partial<Project>) {
  const db = loadDB();
  const { project, role } = getProject(db, projectId, user);
  requireWrite(role);
  const allowed: (keyof Project)[] = ["title", "description", "category", "status", "priority", "color", "tags", "startDate", "targetDate", "workspaceId"];
  for (const k of allowed) if (patch[k] !== undefined) (project as unknown as Record<string, unknown>)[k] = patch[k];
  project.updatedAt = now();
  activity(user.id, "project_updated", `Updated project "${project.title}"`, { projectId });
  await saveDB();
  return projectBundle(db, project);
}
export async function projectAction(user: User, projectId: string, action: string, body: Record<string, unknown>) {
  const db = loadDB();
  const { project, role } = getProject(db, projectId, user);
  if (action === "delete") {
    if (role !== "owner") throw forbidden("Only the project owner can delete it");
    const taskIds = db.tasks.filter((t) => t.projectId === projectId).map((t) => t.id);
    db.projects = db.projects.filter((p) => p.id !== projectId);
    db.phases = db.phases.filter((x) => x.projectId !== projectId);
    db.milestones = db.milestones.filter((x) => x.projectId !== projectId);
    db.tasks = db.tasks.filter((x) => x.projectId !== projectId);
    db.taskDependencies = db.taskDependencies.filter((x) => x.projectId !== projectId);
    db.deliverables = db.deliverables.filter((x) => x.projectId !== projectId);
    db.comments = db.comments.filter((x) => x.projectId !== projectId);
    db.projectMembers = db.projectMembers.filter((x) => x.projectId !== projectId);
    db.roadmapVersions = db.roadmapVersions.filter((x) => x.projectId !== projectId);
    db.roadmapChanges = db.roadmapChanges.filter((x) => x.projectId !== projectId);
    void taskIds;
    audit(user.id, "project.delete", projectId);
    await saveDB();
    return { deleted: true };
  }
  requireWrite(role);
  if (action === "archive" || action === "restore") {
    project.status = action === "archive" ? "archived" : "active";
    project.updatedAt = now();
    activity(user.id, `project_${action}d`, `${action === "archive" ? "Archived" : "Restored"} project "${project.title}"`, { projectId });
    await saveDB();
    return projectBundle(db, project);
  }
  if (action === "duplicate") {
    const copy = await createProject(user, {
      title: `${project.title} (copy)`, description: project.description, category: project.category,
      priority: project.priority, color: project.color, tags: project.tags, workspaceId: project.workspaceId,
      startDate: project.startDate, targetDate: project.targetDate,
    });
    const phaseMap = new Map<string, string>(); const msMap = new Map<string, string>(); const taskMap = new Map<string, string>();
    for (const ph of db.phases.filter((x) => x.projectId === projectId)) {
      const np: Phase = { ...ph, id: id(), projectId: copy.id, createdAt: now() };
      phaseMap.set(ph.id, np.id); db.phases.push(np);
    }
    for (const m of db.milestones.filter((x) => x.projectId === projectId)) {
      const nm: Milestone = { ...m, id: id(), projectId: copy.id, phaseId: m.phaseId ? phaseMap.get(m.phaseId) : undefined, status: "pending", completedAt: undefined, createdAt: now() };
      msMap.set(m.id, nm.id); db.milestones.push(nm);
    }
    for (const t of db.tasks.filter((x) => x.projectId === projectId)) {
      const nt: Task = { ...t, id: id(), projectId: copy.id, milestoneId: t.milestoneId ? msMap.get(t.milestoneId) : undefined, phaseId: t.phaseId ? phaseMap.get(t.phaseId) : undefined, status: "todo", completedAt: undefined, actualMinutes: 0, subtasks: t.subtasks.map((s) => ({ ...s, id: id(), done: false })), createdAt: now(), updatedAt: now() };
      taskMap.set(t.id, nt.id); db.tasks.push(nt);
    }
    for (const d of db.taskDependencies.filter((x) => x.projectId === projectId)) {
      const a = taskMap.get(d.taskId); const b = taskMap.get(d.dependsOnId);
      if (a && b) db.taskDependencies.push({ id: id(), projectId: copy.id, taskId: a, dependsOnId: b, createdAt: now() });
    }
    await saveDB();
    return copy;
  }
  if (action === "invite") {
    if (!canAdmin(role)) throw forbidden("Only project admins/owners can invite collaborators");
    const email = String(body.email || "").trim().toLowerCase();
    const inviteRole = (body.role as string) || "member";
    if (!["admin", "member", "viewer"].includes(inviteRole)) throw bad("Invalid role");
    const target = db.users.find((u) => u.email === email);
    if (!target) throw bad("No NEXSTEP account with that email yet. Invite them to a workspace instead — they can join after registering, or share the workspace invite code.");
    if (projectRole(db, project, target.id)) throw bad("That user already has access to this project");
    db.projectMembers.push({ id: id(), projectId, userId: target.id, role: inviteRole as Project["status"] extends never ? never : "member", createdAt: now() });
    notify(target.id, "invite", "Project invitation", `${user.name} added you to "${project.title}"`, `/app/projects/${projectId}`);
    activity(user.id, "member_invited", `Invited ${target.name} to "${project.title}"`, { projectId });
    await saveDB();
    return { invited: target.email, role: inviteRole };
  }
  throw bad(`Unknown project action: ${action}`);
}

// ---------- Phases / milestones / tasks ----------
export async function createPhase(user: User, input: { projectId: string; title: string; description?: string }) {
  const db = loadDB();
  const { role } = getProject(db, input.projectId, user); requireWrite(role);
  const ph: Phase = { id: id(), projectId: input.projectId, title: input.title.trim(), description: input.description || "", order: db.phases.filter((x) => x.projectId === input.projectId).length, createdAt: now() };
  db.phases.push(ph); await saveDB(); return ph;
}
export async function updatePhase(user: User, phaseId: string, patch: Partial<Phase>, remove = false) {
  const db = loadDB();
  const ph = db.phases.find((x) => x.id === phaseId); if (!ph) throw notFound("Phase not found");
  const { role } = getProject(db, ph.projectId, user); requireWrite(role);
  if (remove) { db.phases = db.phases.filter((x) => x.id !== phaseId); await saveDB(); return { deleted: true }; }
  if (patch.title !== undefined) ph.title = patch.title;
  if (patch.description !== undefined) ph.description = patch.description;
  if (patch.order !== undefined) ph.order = patch.order;
  await saveDB(); return ph;
}
export async function createMilestone(user: User, input: { projectId: string; phaseId?: string; title: string; description?: string; dueDate?: string; weight?: number }) {
  const db = loadDB();
  const { role } = getProject(db, input.projectId, user); requireWrite(role);
  const m: Milestone = {
    id: id(), projectId: input.projectId, phaseId: input.phaseId, title: input.title.trim(),
    description: input.description || "", dueDate: input.dueDate, status: "pending",
    weight: input.weight || 1, order: db.milestones.filter((x) => x.projectId === input.projectId).length, createdAt: now(),
  };
  db.milestones.push(m);
  activity(user.id, "milestone_created", `Added milestone "${m.title}"`, { projectId: input.projectId });
  await saveDB(); return m;
}
export async function updateMilestone(user: User, milestoneId: string, patch: Partial<Milestone>, remove = false) {
  const db = loadDB();
  const m = db.milestones.find((x) => x.id === milestoneId); if (!m) throw notFound("Milestone not found");
  const { role } = getProject(db, m.projectId, user); requireWrite(role);
  if (remove) { db.milestones = db.milestones.filter((x) => x.id !== milestoneId); await saveDB(); return { deleted: true }; }
  for (const k of ["title", "description", "dueDate", "status", "weight", "order", "phaseId"] as const)
    if (patch[k] !== undefined) (m as unknown as Record<string, unknown>)[k] = patch[k];
  if (m.status === "completed" && !m.completedAt) {
    m.completedAt = now();
    activity(user.id, "milestone_completed", `Completed milestone "${m.title}"`, { projectId: m.projectId });
  }
  if (m.status !== "completed") m.completedAt = undefined;
  await saveDB(); return m;
}
export async function createTask(user: User, input: {
  projectId: string; milestoneId?: string; phaseId?: string; title: string; description?: string;
  status?: TaskStatus; priority?: Priority; assigneeId?: string; dueDate?: string;
  estimateMinutes?: number; labels?: string[]; expectedOutput?: string; acceptanceCriteria?: string;
}) {
  const db = loadDB();
  const { project, role } = getProject(db, input.projectId, user); requireWrite(role);
  if (input.assigneeId && !projectRole(db, project, input.assigneeId)) throw bad("Assignee does not have access to this project");
  const t: Task = {
    id: id(), projectId: input.projectId, milestoneId: input.milestoneId, phaseId: input.phaseId,
    title: input.title.trim(), description: input.description || "", status: input.status || "todo",
    priority: input.priority || "medium", assigneeId: input.assigneeId, dueDate: input.dueDate,
    estimateMinutes: input.estimateMinutes, actualMinutes: 0, labels: input.labels || [], subtasks: [],
    expectedOutput: input.expectedOutput, acceptanceCriteria: input.acceptanceCriteria,
    order: db.tasks.filter((x) => x.projectId === input.projectId).length,
    createdBy: user.id, createdAt: now(), updatedAt: now(),
  };
  if (t.status === "completed") t.completedAt = now();
  db.tasks.push(t);
  activity(user.id, "task_created", `Created task "${t.title}"`, { projectId: input.projectId, resourceType: "task", resourceId: t.id });
  if (t.assigneeId && t.assigneeId !== user.id)
    notify(t.assigneeId, "assignment", "Task assigned to you", `"${t.title}" in ${project.title}`, `/app/projects/${project.id}`);
  await saveDB();
  return serializeTask(db, t, db.tasks.filter((x) => x.projectId === input.projectId));
}
function getTask(db: DB, taskId: string, user: User) {
  const t = db.tasks.find((x) => x.id === taskId);
  if (!t) throw notFound("Task not found");
  const { project, role } = getProject(db, t.projectId, user);
  return { task: t, project, role };
}
export async function updateTask(user: User, taskId: string, patch: Partial<Task>, remove = false) {
  const db = loadDB();
  const { task, project, role } = getTask(db, taskId, user); requireWrite(role);
  if (remove) {
    db.tasks = db.tasks.filter((x) => x.id !== taskId);
    db.taskDependencies = db.taskDependencies.filter((d) => d.taskId !== taskId && d.dependsOnId !== taskId);
    await saveDB(); return { deleted: true };
  }
  const prevAssignee = task.assigneeId;
  const prevStatus = task.status;
  for (const k of ["title", "description", "status", "priority", "assigneeId", "dueDate", "estimateMinutes", "labels", "milestoneId", "phaseId", "expectedOutput", "acceptanceCriteria", "order"] as const)
    if (patch[k] !== undefined) (task as unknown as Record<string, unknown>)[k] = patch[k];
  if (task.assigneeId && !projectRole(db, project, task.assigneeId)) throw bad("Assignee does not have access to this project");
  task.updatedAt = now();
  if (task.status === "completed" && prevStatus !== "completed") {
    task.completedAt = now();
    activity(user.id, "task_completed", `Completed task "${task.title}"`, { projectId: task.projectId, resourceType: "task", resourceId: task.id });
    const unblocked = downstream(db.taskDependencies.filter((d) => d.projectId === task.projectId), task.id)
      .map((tid) => db.tasks.find((x) => x.id === tid)).filter(Boolean) as Task[];
    for (const u of unblocked) {
      const siblings = db.tasks.filter((x) => x.projectId === task.projectId);
      if (!isBlocked(u, siblings, db.taskDependencies) && u.assigneeId && u.assigneeId !== user.id)
        notify(u.assigneeId, "unblocked", "Task unblocked", `"${u.title}" can now start`, `/app/projects/${task.projectId}`);
    }
  }
  if (task.status !== "completed") task.completedAt = undefined;
  if (task.assigneeId && task.assigneeId !== prevAssignee && task.assigneeId !== user.id) {
    notify(task.assigneeId, "assignment", "Task assigned to you", `"${task.title}" in ${project.title}`, `/app/projects/${project.id}`);
    activity(user.id, "task_reassigned", `Assigned "${task.title}" to ${userName(db, task.assigneeId)}`, { projectId: task.projectId });
  }
  await saveDB();
  return serializeTask(db, task, db.tasks.filter((x) => x.projectId === task.projectId));
}
export async function taskAction(user: User, taskId: string, action: string, body: Record<string, unknown>) {
  const db = loadDB();
  const { task, role } = getTask(db, taskId, user); requireWrite(role);
  const siblings = () => db.tasks.filter((x) => x.projectId === task.projectId);
  if (action === "comment") {
    const text = String(body.body || "").trim();
    if (!text) throw bad("Comment cannot be empty");
    const c = { id: id(), projectId: task.projectId, taskId, authorId: user.id, body: text, createdAt: now() };
    db.comments.push(c);
    activity(user.id, "comment", `Commented on "${task.title}"`, { projectId: task.projectId });
    await saveDB();
    return { ...c, authorName: user.name };
  }
  if (action === "subtask-add") {
    const title = String(body.title || "").trim(); if (!title) throw bad("Subtask title required");
    task.subtasks.push({ id: id(), title, done: false });
  } else if (action === "subtask-toggle") {
    const s = task.subtasks.find((x) => x.id === body.subtaskId); if (!s) throw notFound("Subtask not found");
    s.done = !s.done;
  } else if (action === "subtask-delete") {
    task.subtasks = task.subtasks.filter((x) => x.id !== body.subtaskId);
  } else if (action === "log-time") {
    const minutes = Number(body.minutes);
    if (!minutes || minutes <= 0 || minutes > 100000) throw bad("Enter minutes greater than 0");
    task.actualMinutes += minutes;
    activity(user.id, "time_logged", `Logged ${minutes}m on "${task.title}"`, { projectId: task.projectId });
  } else if (action === "dependency-add") {
    const dependsOnId = String(body.dependsOnId || "");
    const target = db.tasks.find((x) => x.id === dependsOnId && x.projectId === task.projectId);
    if (!target) throw bad("Dependency task not found in this project");
    const deps = db.taskDependencies.filter((d) => d.projectId === task.projectId);
    if (deps.some((d) => d.taskId === taskId && d.dependsOnId === dependsOnId)) throw bad("That dependency already exists");
    if (wouldCycle(deps, taskId, dependsOnId))
      throw bad(`Circular dependency prevented: "${target.title}" already depends (directly or indirectly) on "${task.title}".`);
    db.taskDependencies.push({ id: id(), projectId: task.projectId, taskId, dependsOnId, createdAt: now() });
    activity(user.id, "dependency_added", `"${task.title}" now depends on "${target.title}"`, { projectId: task.projectId });
  } else if (action === "dependency-remove") {
    db.taskDependencies = db.taskDependencies.filter((d) => !(d.taskId === taskId && d.dependsOnId === body.dependsOnId));
  } else throw bad(`Unknown task action: ${action}`);
  task.updatedAt = now();
  await saveDB();
  return serializeTask(db, task, siblings());
}

// ---------- Deliverables ----------
export function listDeliverables(user: User, projectId?: string) {
  const db = loadDB();
  const visible = new Set(visibleProjects(db, user.id).map((p) => p.id));
  return db.deliverables
    .filter((d) => visible.has(d.projectId) && (!projectId || d.projectId === projectId))
    .map((d) => ({
      ...d,
      projectTitle: db.projects.find((p) => p.id === d.projectId)?.title,
      milestoneTitle: db.milestones.find((m) => m.id === d.milestoneId)?.title,
      taskTitle: db.tasks.find((t) => t.id === d.taskId)?.title,
      reviews: db.deliverableReviews.filter((r) => r.deliverableId === d.id)
        .map((r) => ({ ...r, reviewerName: userName(db, r.reviewerId) })),
      file: d.fileId ? db.attachments.find((a) => a.id === d.fileId) : undefined,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function createDeliverable(user: User, input: Partial<Deliverable> & { projectId: string; title: string }) {
  const db = loadDB();
  const { role } = getProject(db, input.projectId, user); requireWrite(role);
  const d: Deliverable = {
    id: id(), projectId: input.projectId, milestoneId: input.milestoneId, taskId: input.taskId,
    title: input.title.trim(), description: input.description || "", type: input.type || "document",
    state: "not_submitted", url: input.url, text: input.text, fileId: input.fileId, notes: input.notes,
    createdAt: now(), updatedAt: now(),
  };
  db.deliverables.push(d);
  activity(user.id, "deliverable_created", `Added deliverable "${d.title}"`, { projectId: d.projectId });
  await saveDB();
  return d;
}
function getDeliverable(db: DB, deliverableId: string, user: User) {
  const d = db.deliverables.find((x) => x.id === deliverableId);
  if (!d) throw notFound("Deliverable not found");
  const { project, role } = getProject(db, d.projectId, user);
  return { deliverable: d, project, role };
}
export async function updateDeliverable(user: User, deliverableId: string, patch: Partial<Deliverable>, remove = false) {
  const db = loadDB();
  const { deliverable: d, role } = getDeliverable(db, deliverableId, user); requireWrite(role);
  if (remove) {
    db.deliverables = db.deliverables.filter((x) => x.id !== deliverableId);
    db.deliverableReviews = db.deliverableReviews.filter((r) => r.deliverableId !== deliverableId);
    await saveDB(); return { deleted: true };
  }
  for (const k of ["title", "description", "type", "url", "text", "fileId", "notes", "milestoneId", "taskId"] as const)
    if (patch[k] !== undefined) (d as unknown as Record<string, unknown>)[k] = patch[k];
  d.updatedAt = now();
  await saveDB();
  return d;
}
export async function deliverableAction(user: User, deliverableId: string, action: string, body: Record<string, unknown>) {
  const db = loadDB();
  const { deliverable: d, project, role } = getDeliverable(db, deliverableId, user); requireWrite(role);
  if (action === "submit") {
    if (body.url !== undefined) d.url = String(body.url);
    if (body.text !== undefined) d.text = String(body.text);
    if (body.fileId !== undefined) d.fileId = String(body.fileId);
    if (body.notes !== undefined) d.notes = String(body.notes);
    if (!d.url && !d.text && !d.fileId) throw bad("Add a URL, text, or file before submitting — proof must point at something real.");
    if (d.url && !/^https?:\/\//i.test(d.url)) throw bad("URL must start with http:// or https://");
    d.state = "submitted"; d.submittedBy = user.id; d.submittedAt = now();
    activity(user.id, "deliverable_submitted", `Submitted deliverable "${d.title}"`, { projectId: d.projectId });
    for (const m of collectProjectMembers(db, project))
      if (m.userId !== user.id && (m.role === "owner" || m.role === "admin"))
        notify(m.userId, "review", "Deliverable awaiting review", `"${d.title}" in ${project.title}`, `/app/projects/${project.id}`);
  } else if (action === "review") {
    const decision = String(body.decision || "");
    if (!["accepted", "revision_required", "comment", "under_review"].includes(decision)) throw bad("Invalid review decision");
    if (decision === "under_review") d.state = "under_review";
    else {
      d.state = decision === "comment" ? d.state : (decision as Deliverable["state"]);
      db.deliverableReviews.push({
        id: id(), deliverableId, reviewerId: user.id,
        decision: decision as "accepted" | "revision_required" | "comment",
        note: String(body.note || ""), aiAssessment: false, createdAt: now(),
      });
    }
    activity(user.id, decision === "accepted" ? "deliverable_accepted" : "deliverable_reviewed",
      `${decision === "accepted" ? "Accepted" : "Reviewed"} deliverable "${d.title}"`, { projectId: d.projectId });
    if (d.submittedBy && d.submittedBy !== user.id)
      notify(d.submittedBy, "review", "Deliverable review update", `"${d.title}": ${d.state.replace(/_/g, " ")}`, `/app/projects/${project.id}`);
  } else if (action === "ai-review") {
    const task = db.tasks.find((t) => t.id === d.taskId);
    const text = await aiReviewDeliverable(user,
      `Deliverable: ${d.title}\nType: ${d.type}\nDescription: ${d.description}\nURL: ${d.url || "none"}\nText submission: ${(d.text || "").slice(0, 4000) || "none"}\nNotes: ${d.notes || "none"}\nAcceptance criteria: ${task?.acceptanceCriteria || "not specified"}\nExpected output: ${task?.expectedOutput || "not specified"}`);
    db.deliverableReviews.push({
      id: id(), deliverableId, reviewerId: user.id, decision: "comment",
      note: text, aiAssessment: true, createdAt: now(),
    });
    if (d.state === "submitted") d.state = "under_review";
    activity(user.id, "deliverable_ai_review", `AI assessment added to "${d.title}" (labeled AI assessment, not verification)`, { projectId: d.projectId });
  } else throw bad(`Unknown deliverable action: ${action}`);
  d.updatedAt = now();
  await saveDB();
  return listDeliverables(user, d.projectId).find((x) => x.id === d.id);
}

// ---------- Goal decomposer / onboarding ----------
export async function decompose(user: User, input: { goal: string; category: Category; horizon: string; targetDate?: string; resources?: string; hoursPerWeek?: number; useAi?: boolean }) {
  if (input.useAi && aiStatus().configured) {
    const plan = await aiDecompose(user, input);
    return { plan, source: "ai" as const, label: "AI-generated plan — review and edit before approving. Estimates are estimates." };
  }
  const plan = deterministicPlan(input);
  return {
    plan, source: "planner" as const,
    label: aiStatus().configured
      ? "Template-based planner (deterministic). Switch on AI generation for a generated plan."
      : "Template-based planner — connect AI (ANTHROPIC_API_KEY or AI_API_KEY) for generated plans. Estimates are estimates.",
  };
}
export async function regeneratePhase(user: User, input: { goal: string; category: Category; horizon: string; resources?: string; phaseTitle: string; useAi?: boolean }) {
  const { plan, source, label } = await decompose(user, { ...input, goal: `${input.goal} — focus only on the "${input.phaseTitle}" phase` });
  return { phase: plan.phases[0], source, label };
}
function spreadDates(count: number, targetDate?: string): (string | undefined)[] {
  if (!targetDate) return Array(count).fill(undefined);
  const end = new Date(targetDate).getTime();
  const start = Date.now();
  if (end <= start) return Array(count).fill(targetDate);
  return Array.from({ length: count }, (_, i) =>
    new Date(start + ((end - start) * (i + 1)) / count).toISOString().slice(0, 10));
}
export async function approvePlan(user: User, input: {
  goal: string; category: Category; horizon: string; targetDate?: string; resources?: string;
  plan: Plan; source: "ai" | "planner"; workspaceId?: string; projectTitle?: string;
}) {
  const db = loadDB();
  const plan = validatePlan(input.plan); // re-validate: never trust client/AI structure
  const project = await createProject(user, {
    title: input.projectTitle?.trim() || input.goal.trim().slice(0, 80),
    description: plan.summary, category: input.category, priority: "high",
    workspaceId: input.workspaceId, targetDate: input.targetDate, startDate: now().slice(0, 10),
  });
  const goal = {
    id: id(), userId: user.id, projectId: project.id, text: input.goal, category: input.category,
    horizon: input.horizon, targetDate: input.targetDate, resources: input.resources,
    summary: plan.summary, outcome: plan.outcome, assumptions: plan.assumptions,
    missingInfo: plan.missingInfo, challenges: plan.challenges,
    source: input.source, createdAt: now(),
  };
  db.goals.push(goal);
  const proj = db.projects.find((p) => p.id === project.id)!;
  proj.goalId = goal.id;
  const totalTasks = plan.phases.flatMap((p) => p.milestones.flatMap((m) => m.tasks)).length;
  const dates = spreadDates(totalTasks, input.targetDate);
  let dateIdx = 0;
  const keyToTask = new Map<string, string>();
  const pendingDeps: [string, string][] = [];
  plan.phases.forEach((ph, pi) => {
    const phase: Phase = { id: id(), projectId: project.id, title: ph.title, description: ph.description, order: pi, createdAt: now() };
    db.phases.push(phase);
    ph.milestones.forEach((ms, mi) => {
      const milestone: Milestone = {
        id: id(), projectId: project.id, phaseId: phase.id, title: ms.title, description: ms.description,
        status: "pending", weight: 1, order: pi * 10 + mi, createdAt: now(),
      };
      db.milestones.push(milestone);
      let lastDue: string | undefined;
      ms.tasks.forEach((t, ti) => {
        const due = dates[dateIdx++];
        lastDue = due;
        const task: Task = {
          id: id(), projectId: project.id, milestoneId: milestone.id, phaseId: phase.id,
          title: t.title, description: t.description, status: "todo", priority: t.priority,
          dueDate: due, estimateMinutes: Math.round(t.estimateHours * 60), actualMinutes: 0,
          labels: [], subtasks: [], expectedOutput: t.expectedOutput,
          acceptanceCriteria: t.acceptanceCriteria, order: dateIdx,
          createdBy: user.id, createdAt: now(), updatedAt: now(),
        };
        void ti;
        db.tasks.push(task);
        keyToTask.set(t.key, task.id);
        for (const depKey of t.dependsOnKeys) pendingDeps.push([task.id, depKey]);
        if (t.deliverable) {
          db.deliverables.push({
            id: id(), projectId: project.id, milestoneId: milestone.id, taskId: task.id,
            title: t.deliverable.title, description: `Proof for: ${t.title}`,
            type: t.deliverable.type, state: "not_submitted", createdAt: now(), updatedAt: now(),
          });
        }
      });
      milestone.dueDate = lastDue;
    });
  });
  for (const [taskId, depKey] of pendingDeps) {
    const dependsOnId = keyToTask.get(depKey);
    if (dependsOnId && dependsOnId !== taskId)
      db.taskDependencies.push({ id: id(), projectId: project.id, taskId, dependsOnId, createdAt: now() });
  }
  user.onboarded = true;
  activity(user.id, "roadmap_created", `Created roadmap for "${project.title}" (${input.source === "ai" ? "AI-generated" : "template planner"}, approved by user)`, { projectId: project.id });
  await recordRoadmapVersion(db, proj, user.id, "Approved plan v1", `Plan approved from ${input.source === "ai" ? "AI generation" : "template planner"}`);
  audit(user.id, "plan.approve", project.id);
  await saveDB();
  return projectDetail(user, project.id);
}

// ---------- Adaptive roadmap ----------
export function roadmapInfo(user: User, projectId: string) {
  const db = loadDB();
  const { project } = getProject(db, projectId, user);
  const tasks = db.tasks.filter((t) => t.projectId === projectId);
  const milestones = db.milestones.filter((m) => m.projectId === projectId);
  return {
    analysis: roadmapAnalysis(project, tasks, milestones),
    versions: db.roadmapVersions.filter((v) => v.projectId === projectId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    changes: db.roadmapChanges.filter((c) => c.projectId === projectId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}
export async function roadmapAction(user: User, projectId: string, action: string, body: Record<string, unknown>) {
  const db = loadDB();
  const { project, role } = getProject(db, projectId, user); requireWrite(role);
  const tasks = db.tasks.filter((t) => t.projectId === projectId);
  const milestones = db.milestones.filter((m) => m.projectId === projectId);
  const analysis = roadmapAnalysis(project, tasks, milestones);
  if (action === "keep") {
    await recordRoadmapVersion(db, project, user.id, "Kept original roadmap", `User reviewed slippage (${analysis.overdueCount} overdue) and kept the original roadmap`);
    activity(user.id, "roadmap_updated", `Kept original roadmap for "${project.title}"`, { projectId });
    await saveDB();
    return { applied: "keep", analysis };
  }
  if (action === "adjust") {
    const days = Math.max(1, Math.min(365, Number(body.days) || analysis.suggestedShiftDays || 7));
    let shifted = 0;
    const shift = (d?: string) => d ? new Date(new Date(d).getTime() + days * 86400_000).toISOString().slice(0, 10) : d;
    for (const t of tasks) if (t.status !== "completed" && t.dueDate && isOverdue(t.dueDate, false)) { t.dueDate = shift(t.dueDate); t.updatedAt = now(); shifted++; }
    for (const m of milestones) if (m.status !== "completed" && m.dueDate && m.dueDate.slice(0, 10) < now().slice(0, 10)) { m.dueDate = shift(m.dueDate); shifted++; }
    if (project.targetDate && body.shiftTarget !== false) project.targetDate = shift(project.targetDate);
    project.updatedAt = now();
    await recordRoadmapVersion(db, project, user.id, `Adjusted deadlines +${days}d`, `Shifted ${shifted} overdue deadline(s) by ${days} days after user confirmation`);
    activity(user.id, "roadmap_updated", `Adjusted roadmap deadlines (+${days} days) for "${project.title}"`, { projectId });
    await saveDB();
    return { applied: "adjust", days, shifted };
  }
  if (action === "reorganize") {
    // Re-spread open tasks evenly between today and target date, respecting dependency order.
    const deps = db.taskDependencies.filter((d) => d.projectId === projectId);
    const open = tasks.filter((t) => t.status !== "completed");
    const { topoOrder } = await import("./deps");
    const ordered = topoOrder(open, deps);
    const dates = spreadDates(ordered.length, project.targetDate || new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10));
    ordered.forEach((t, i) => { t.dueDate = dates[i]; t.order = i; t.updatedAt = now(); });
    await recordRoadmapVersion(db, project, user.id, "Reorganized remaining work", `Re-spread ${ordered.length} open tasks in dependency order after user confirmation`);
    activity(user.id, "roadmap_updated", `Reorganized roadmap for "${project.title}"`, { projectId });
    await saveDB();
    return { applied: "reorganize", tasks: ordered.length };
  }
  if (action === "deadline-proposal") {
    const taskId = String(body.taskId || "");
    const task = tasks.find((t) => t.id === taskId);
    if (!task) throw notFound("Task not found");
    const deps = db.taskDependencies.filter((d) => d.projectId === projectId);
    const affected = downstream(deps, taskId).map((tid) => tasks.find((t) => t.id === tid)).filter(Boolean) as Task[];
    return {
      task: { id: task.id, title: task.title, dueDate: task.dueDate },
      proposedDueDate: body.newDueDate,
      affectedDownstream: affected.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate, status: t.status })),
      note: "No deadlines change until you confirm.",
    };
  }
  throw bad(`Unknown roadmap action: ${action}`);
}
export function compareRoadmaps(user: User, projectId: string, aId: string, bId: string) {
  const db = loadDB();
  getProject(db, projectId, user);
  const a = db.roadmapVersions.find((v) => v.id === aId && v.projectId === projectId);
  const b = db.roadmapVersions.find((v) => v.id === bId && v.projectId === projectId);
  if (!a || !b) throw notFound("Roadmap version not found");
  const diffTasks = b.snapshot.tasks.map((bt) => {
    const at = a.snapshot.tasks.find((x) => x.id === bt.id);
    return { title: bt.title, from: at ? `${at.status}${at.dueDate ? ` due ${at.dueDate}` : ""}` : "new", to: `${bt.status}${bt.dueDate ? ` due ${bt.dueDate}` : ""}`, changed: !at || at.status !== bt.status || at.dueDate !== bt.dueDate };
  });
  return { from: { label: a.label, createdAt: a.createdAt, targetDate: a.snapshot.targetDate }, to: { label: b.label, createdAt: b.createdAt, targetDate: b.snapshot.targetDate }, tasks: diffTasks };
}

// ---------- Project intelligence ----------
export const SUGGESTED_QUESTIONS = [
  "What should I work on next?", "Why is this milestone delayed?", "What is blocking this project?",
  "Which tasks have the highest priority?", "Summarize my progress this week.",
  "What is the most important remaining deliverable?", "Is my current timeline realistic?",
];
function projectContext(db: DB, project: Project): string {
  const tasks = db.tasks.filter((t) => t.projectId === project.id);
  const milestones = db.milestones.filter((m) => m.projectId === project.id);
  const deliverables = db.deliverables.filter((d) => d.projectId === project.id);
  const deps = db.taskDependencies.filter((d) => d.projectId === project.id);
  const rc = realityCheck(project, tasks, milestones, deliverables, deps);
  const lines = [
    `Project: ${project.title} (${project.category}, ${project.status}, target ${project.targetDate || "none"})`,
    `Description: ${project.description}`,
    `Milestones: ${milestones.map((m) => `${m.title} [${m.status}${m.dueDate ? `, due ${m.dueDate}` : ""}]`).join("; ") || "none"}`,
    `Tasks: ${tasks.map((t) => `${t.title} [${t.status}, ${t.priority}${t.dueDate ? `, due ${t.dueDate}` : ""}${isBlocked(t, tasks, deps) ? ", BLOCKED" : ""}]`).join("; ") || "none"}`,
    `Deliverables: ${deliverables.map((d) => `${d.title} [${d.state}]`).join("; ") || "none"}`,
    `Reality check: ${rc.insights.map((i) => `${i.title} — ${i.detail}`).join(" | ")}`,
    `Next actions: ${rc.nextActions.map((a) => `${a.title} (${a.reason})`).join("; ") || "none"}`,
  ];
  return lines.join("\n").slice(0, 12000);
}
export async function intelligenceChat(user: User, projectId: string, question: string) {
  const db = loadDB();
  const { project } = getProject(db, projectId, user);
  let conv = db.aiConversations.find((c) => c.userId === user.id && c.projectId === projectId);
  if (!conv) {
    conv = { id: id(), userId: user.id, projectId, title: project.title, createdAt: now(), updatedAt: now() };
    db.aiConversations.push(conv);
  }
  const history = db.aiMessages.filter((m) => m.conversationId === conv!.id).map((m) => ({ role: m.role, content: m.content }));
  db.aiMessages.push({ id: id(), conversationId: conv.id, role: "user", content: question, createdAt: now() });
  let answer: string; let source: string; let provider: string | undefined; let model: string | undefined;
  if (aiStatus().configured) {
    const r = await aiChat(user, projectContext(db, project), question, history);
    answer = r.text; source = "ai"; provider = r.provider; model = r.model;
  } else {
    // Deterministic, data-grounded answer — labeled, never presented as AI.
    const tasks = db.tasks.filter((t) => t.projectId === projectId);
    const milestones = db.milestones.filter((m) => m.projectId === projectId);
    const deliverables = db.deliverables.filter((d) => d.projectId === projectId);
    const deps = db.taskDependencies.filter((d) => d.projectId === projectId);
    const rc = realityCheck(project, tasks, milestones, deliverables, deps);
    const q = question.toLowerCase();
    if (q.includes("next") || q.includes("work on"))
      answer = rc.nextActions.length
        ? `Based on priority, due dates, and downstream impact, work on:\n${rc.nextActions.map((a, i) => `${i + 1}. ${a.title} — ${a.reason}`).join("\n")}`
        : "No unblocked open tasks. Check blocked tasks or add the next task.";
    else if (q.includes("block"))
      answer = rc.insights.filter((i) => i.title.toLowerCase().includes("block")).map((i) => `${i.title}. ${i.detail}`).join("\n") || "Nothing is currently blocked according to the dependency graph.";
    else if (q.includes("deliverable")) {
      const pending = deliverables.filter((d) => d.state !== "accepted");
      answer = pending.length
        ? `Most important remaining deliverable: "${pending[0].title}" (${pending[0].state.replace(/_/g, " ")}). ${pending.length} deliverable(s) are not yet accepted of ${deliverables.length} total.`
        : "All deliverables are accepted.";
    } else if (q.includes("timeline") || q.includes("realistic") || q.includes("delay")) {
      const ra = roadmapAnalysis(project, tasks, milestones);
      answer = `${ra.recommendation} Planned by now: ${ra.plannedByNow}, completed by now: ${ra.completedByNow}, overdue: ${ra.overdueCount}, open: ${ra.openCount}.`;
    } else if (q.includes("priorit")) {
      const top = tasks.filter((t) => t.status !== "completed" && (t.priority === "urgent" || t.priority === "high"));
      answer = top.length ? `Highest-priority open tasks:\n${top.map((t) => `- ${t.title} (${t.priority}${t.dueDate ? `, due ${t.dueDate}` : ""}, ${t.status})`).join("\n")}` : "No high/urgent open tasks.";
    } else
      answer = rc.insights.map((i) => `• ${i.title}: ${i.detail}${i.action ? ` → ${i.action}` : ""}`).join("\n");
    answer += "\n\n— Deterministic analysis from your project data (no AI provider configured). Connect ANTHROPIC_API_KEY or AI_API_KEY for conversational AI.";
    source = "deterministic";
  }
  const msg = { id: id(), conversationId: conv.id, role: "assistant" as const, content: answer, provider, model, promptTemplate: source === "ai" ? "project-intelligence@v1" : "deterministic", createdAt: now() };
  db.aiMessages.push(msg);
  conv.updatedAt = now();
  await saveDB();
  return { answer, source, provider, model, conversationId: conv.id };
}
export function intelligenceHistory(user: User, projectId: string) {
  const db = loadDB();
  getProject(db, projectId, user);
  const conv = db.aiConversations.find((c) => c.userId === user.id && c.projectId === projectId);
  return {
    messages: conv ? db.aiMessages.filter((m) => m.conversationId === conv.id) : [],
    suggestedQuestions: SUGGESTED_QUESTIONS,
    ai: aiStatus(),
  };
}

// ---------- Calendar ----------
export function calendarData(user: User, from: string, to: string) {
  const db = loadDB();
  const visible = visibleProjects(db, user.id);
  const visibleIds = new Set(visible.map((p) => p.id));
  const inRange = (d?: string) => !!d && d.slice(0, 10) >= from && d.slice(0, 10) <= to;
  return {
    events: db.calendarEvents.filter((e) => e.ownerId === user.id || (e.projectId && visibleIds.has(e.projectId))),
    taskDeadlines: db.tasks.filter((t) => visibleIds.has(t.projectId) && inRange(t.dueDate) && t.status !== "completed")
      .map((t) => ({ id: t.id, title: t.title, date: t.dueDate, projectId: t.projectId, projectTitle: visible.find((p) => p.id === t.projectId)?.title, priority: t.priority })),
    milestones: db.milestones.filter((m) => visibleIds.has(m.projectId) && inRange(m.dueDate))
      .map((m) => ({ id: m.id, title: m.title, date: m.dueDate, projectId: m.projectId, status: m.status })),
  };
}
export async function createEvent(user: User, input: { title: string; description?: string; startsAt: string; endsAt: string; allDay?: boolean; projectId?: string }) {
  const db = loadDB();
  if (input.projectId) { const { role } = getProject(db, input.projectId, user); requireWrite(role); }
  if (new Date(input.endsAt) < new Date(input.startsAt)) throw bad("Event end must be after its start");
  const e = {
    id: id(), ownerId: user.id, projectId: input.projectId, title: input.title.trim(),
    description: input.description || "", startsAt: input.startsAt, endsAt: input.endsAt,
    allDay: !!input.allDay, createdAt: now(), updatedAt: now(),
  };
  db.calendarEvents.push(e);
  await saveDB();
  return e;
}
export async function updateEvent(user: User, eventId: string, patch: Record<string, unknown>, remove = false) {
  const db = loadDB();
  const e = db.calendarEvents.find((x) => x.id === eventId);
  if (!e || (e.ownerId !== user.id && !(e.projectId && projectRole(db, db.projects.find((p) => p.id === e.projectId)!, user.id))))
    throw notFound("Event not found");
  if (remove) { db.calendarEvents = db.calendarEvents.filter((x) => x.id !== eventId); await saveDB(); return { deleted: true }; }
  for (const k of ["title", "description", "startsAt", "endsAt", "allDay"] as const)
    if (patch[k] !== undefined) (e as unknown as Record<string, unknown>)[k] = patch[k];
  if (new Date(e.endsAt) < new Date(e.startsAt)) throw bad("Event end must be after its start");
  e.updatedAt = now();
  await saveDB();
  return e;
}

// ---------- Knowledge vault ----------
export function listKnowledge(user: User, q?: string, type?: string, projectId?: string) {
  const db = loadDB();
  const wsIds = visibleWorkspaceIds(db, user.id);
  const visibleProj = new Set(visibleProjects(db, user.id).map((p) => p.id));
  return db.knowledgeItems.filter((k) =>
    (k.ownerId === user.id || (k.workspaceId && wsIds.includes(k.workspaceId)) || (k.projectId && visibleProj.has(k.projectId))) &&
    (!type || k.type === type) && (!projectId || k.projectId === projectId) &&
    (!q || `${k.title} ${k.content} ${k.tags.join(" ")}`.toLowerCase().includes(q.toLowerCase())),
  ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
export async function createKnowledge(user: User, input: Record<string, unknown>) {
  const db = loadDB();
  if (input.projectId) { const { role } = getProject(db, String(input.projectId), user); requireWrite(role); }
  if (input.workspaceId && !workspaceRole(db, String(input.workspaceId), user.id)) throw notFound("Workspace not found");
  const item = {
    id: id(), ownerId: user.id, workspaceId: input.workspaceId as string | undefined,
    projectId: input.projectId as string | undefined, title: String(input.title || "").trim(),
    content: String(input.content || ""), type: (input.type as never) || "note",
    url: input.url as string | undefined, tags: (input.tags as string[]) || [],
    createdAt: now(), updatedAt: now(),
  };
  if (!item.title) throw bad("Title required");
  db.knowledgeItems.push(item);
  await saveDB();
  return item;
}
export async function updateKnowledge(user: User, itemId: string, patch: Record<string, unknown>, remove = false) {
  const db = loadDB();
  const item = db.knowledgeItems.find((k) => k.id === itemId);
  if (!item || (item.ownerId !== user.id && !(item.workspaceId && canWrite(workspaceRole(db, item.workspaceId, user.id)))))
    throw notFound("Knowledge item not found");
  if (remove) { db.knowledgeItems = db.knowledgeItems.filter((k) => k.id !== itemId); await saveDB(); return { deleted: true }; }
  for (const k of ["title", "content", "type", "url", "tags", "projectId"] as const)
    if (patch[k] !== undefined) (item as unknown as Record<string, unknown>)[k] = patch[k];
  item.updatedAt = now();
  await saveDB();
  return item;
}

// ---------- Workspaces & invites ----------
export function listWorkspaces(user: User) {
  const db = loadDB();
  return db.workspaceMembers.filter((m) => m.userId === user.id).map((m) => {
    const ws = db.workspaces.find((w) => w.id === m.workspaceId)!;
    return {
      ...ws, myRole: m.role,
      members: db.workspaceMembers.filter((x) => x.workspaceId === ws.id).map((x) => ({
        userId: x.userId, name: userName(db, x.userId),
        email: db.users.find((u) => u.id === x.userId)?.email, role: x.role,
      })),
      invitations: db.invitations.filter((i) => i.workspaceId === ws.id && i.status === "pending"),
      projectCount: db.projects.filter((p) => p.workspaceId === ws.id).length,
    };
  });
}
export async function createWorkspace(user: User, name: string) {
  const db = loadDB();
  const owned = db.workspaces.filter((w) => w.ownerId === user.id).length;
  const limit = ENTITLEMENTS[user.plan].maxWorkspaces;
  if (owned >= limit) throw new ApiError(403, `Workspace limit reached for the ${user.plan} plan (${limit}).`);
  const ws = { id: id(), name: name.trim(), ownerId: user.id, createdAt: now(), updatedAt: now() };
  db.workspaces.push(ws);
  db.workspaceMembers.push({ id: id(), workspaceId: ws.id, userId: user.id, role: "owner", createdAt: now() });
  activity(user.id, "workspace_created", `Created workspace "${ws.name}"`, { workspaceId: ws.id });
  await saveDB();
  return listWorkspaces(user).find((w) => w.id === ws.id);
}
export async function workspaceAction(user: User, workspaceId: string, action: string, body: Record<string, unknown>) {
  const db = loadDB();
  const ws = db.workspaces.find((w) => w.id === workspaceId);
  const myRole = ws ? workspaceRole(db, workspaceId, user.id) : null;
  if (!ws || !myRole) throw notFound("Workspace not found");
  if (action === "rename") {
    if (!canAdmin(myRole)) throw forbidden("Only workspace admins/owners can rename it");
    ws.name = String(body.name || "").trim() || ws.name;
    ws.updatedAt = now();
  } else if (action === "invite") {
    if (!canAdmin(myRole)) throw forbidden("Only workspace admins/owners can invite members");
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.role || "member");
    if (!["admin", "member", "viewer"].includes(role)) throw bad("Invalid role");
    const inv = {
      id: id(), workspaceId, email, role: role as "member", code: shortCode(),
      invitedBy: user.id, status: "pending" as const, createdAt: now(),
      expiresAt: new Date(Date.now() + 14 * 86400_000).toISOString(),
    };
    db.invitations.push(inv);
    const target = db.users.find((u) => u.email === email);
    if (target) notify(target.id, "invite", "Workspace invitation", `${user.name} invited you to "${ws.name}". Use code ${inv.code} in Workspaces to join.`, "/app/workspaces");
    activity(user.id, "member_invited", `Invited ${email} to workspace "${ws.name}"`, { workspaceId });
    await saveDB();
    return {
      invitation: inv,
      emailSent: false,
      note: "No email was sent (mail provider not configured). Share the invite code/link with the person; they can join after registering.",
      joinPath: `/app/workspaces?code=${inv.code}`,
    };
  } else if (action === "remove-member") {
    if (!canAdmin(myRole)) throw forbidden("Only workspace admins/owners can remove members");
    const targetId = String(body.userId || "");
    if (targetId === ws.ownerId) throw bad("The workspace owner cannot be removed");
    db.workspaceMembers = db.workspaceMembers.filter((m) => !(m.workspaceId === workspaceId && m.userId === targetId));
    activity(user.id, "member_removed", `Removed a member from "${ws.name}"`, { workspaceId });
  } else if (action === "set-role") {
    if (myRole !== "owner") throw forbidden("Only the workspace owner can change roles");
    const m = db.workspaceMembers.find((x) => x.workspaceId === workspaceId && x.userId === body.userId);
    if (!m) throw notFound("Member not found");
    if (m.userId === ws.ownerId) throw bad("The owner's role cannot be changed");
    const role = String(body.role || "");
    if (!["admin", "member", "viewer"].includes(role)) throw bad("Invalid role");
    m.role = role as typeof m.role;
  } else if (action === "revoke-invite") {
    if (!canAdmin(myRole)) throw forbidden("Only workspace admins/owners can revoke invitations");
    const inv = db.invitations.find((i) => i.id === body.invitationId && i.workspaceId === workspaceId);
    if (inv) inv.status = "revoked";
  } else if (action === "delete") {
    if (myRole !== "owner") throw forbidden("Only the workspace owner can delete it");
    db.workspaces = db.workspaces.filter((w) => w.id !== workspaceId);
    db.workspaceMembers = db.workspaceMembers.filter((m) => m.workspaceId !== workspaceId);
    db.invitations = db.invitations.filter((i) => i.workspaceId !== workspaceId);
    for (const p of db.projects) if (p.workspaceId === workspaceId) p.workspaceId = undefined;
    audit(user.id, "workspace.delete", workspaceId);
    await saveDB();
    return { deleted: true };
  } else throw bad(`Unknown workspace action: ${action}`);
  await saveDB();
  return listWorkspaces(user).find((w) => w.id === workspaceId);
}
export async function acceptInvite(user: User, code: string) {
  const db = loadDB();
  const inv = db.invitations.find((i) => i.code === code.trim().toUpperCase() && i.status === "pending");
  if (!inv) throw bad("Invite code not found or already used");
  if (inv.expiresAt < now()) throw bad("This invitation has expired");
  if (workspaceRole(db, inv.workspaceId, user.id)) throw bad("You are already a member of this workspace");
  db.workspaceMembers.push({ id: id(), workspaceId: inv.workspaceId, userId: user.id, role: inv.role, createdAt: now() });
  inv.status = "accepted";
  const ws = db.workspaces.find((w) => w.id === inv.workspaceId);
  activity(user.id, "member_joined", `Joined workspace "${ws?.name}"`, { workspaceId: inv.workspaceId });
  notify(inv.invitedBy, "invite", "Invitation accepted", `${user.name} joined "${ws?.name}"`, "/app/workspaces");
  await saveDB();
  return { joined: ws?.name, role: inv.role };
}

// ---------- Activity / notifications / search / analytics ----------
export function listActivity(user: User, projectId?: string, type?: string) {
  const db = loadDB();
  const visibleProj = new Set(visibleProjects(db, user.id).map((p) => p.id));
  const wsIds = visibleWorkspaceIds(db, user.id);
  return db.activityEvents
    .filter((e) => e.actorId === user.id || (e.projectId && visibleProj.has(e.projectId)) || (e.workspaceId && wsIds.includes(e.workspaceId)))
    .filter((e) => (!projectId || e.projectId === projectId) && (!type || e.type === type))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 200)
    .map((e) => ({ ...e, actorName: userName(db, e.actorId), projectTitle: db.projects.find((p) => p.id === e.projectId)?.title }));
}
export async function listNotifications(user: User) {
  const db = loadDB();
  // Generate deadline/overdue notifications from real dates on read (deduped per day).
  const todayStr = now().slice(0, 10);
  const visible = visibleProjects(db, user.id);
  const visibleIds = new Set(visible.map((p) => p.id));
  if (user.prefs.notifyDeadlines) {
    for (const t of db.tasks.filter((x) => visibleIds.has(x.projectId) && x.status !== "completed" && x.dueDate)) {
      const days = Math.round((new Date(t.dueDate!.slice(0, 10)).getTime() - new Date(todayStr).getTime()) / 86400_000);
      const mine = t.assigneeId === user.id || db.projects.find((p) => p.id === t.projectId)?.ownerId === user.id;
      if (!mine) continue;
      if (days < 0) notify(user.id, "overdue", "Task overdue", `"${t.title}" was due ${t.dueDate!.slice(0, 10)}`, `/app/projects/${t.projectId}`, `overdue:${t.id}:${todayStr}`);
      else if (days <= 2) notify(user.id, "deadline", "Deadline approaching", `"${t.title}" is due ${t.dueDate!.slice(0, 10)}`, `/app/projects/${t.projectId}`, `deadline:${t.id}:${todayStr}`);
    }
    await saveDB();
  }
  const items = db.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100);
  return { items, unread: items.filter((n) => !n.read).length };
}
export async function notificationAction(user: User, action: string, notificationId?: string) {
  const db = loadDB();
  if (action === "read-all") db.notifications.forEach((n) => { if (n.userId === user.id) n.read = true; });
  else if (action === "read") {
    const n = db.notifications.find((x) => x.id === notificationId && x.userId === user.id);
    if (n) n.read = true;
  } else throw bad("Unknown notification action");
  await saveDB();
  return listNotifications(user);
}
export function searchAll(user: User, q: string) {
  const db = loadDB();
  const needle = q.trim().toLowerCase();
  if (!needle) return { projects: [], tasks: [], milestones: [], deliverables: [], knowledge: [] };
  const visible = visibleProjects(db, user.id);
  const visibleIds = new Set(visible.map((p) => p.id));
  const hit = (...fields: (string | undefined)[]) => fields.some((f) => f?.toLowerCase().includes(needle));
  return {
    projects: visible.filter((p) => hit(p.title, p.description, p.tags.join(" "))).slice(0, 8).map((p) => ({ id: p.id, title: p.title, status: p.status })),
    tasks: db.tasks.filter((t) => visibleIds.has(t.projectId) && hit(t.title, t.description, t.labels.join(" "))).slice(0, 8)
      .map((t) => ({ id: t.id, title: t.title, projectId: t.projectId, status: t.status })),
    milestones: db.milestones.filter((m) => visibleIds.has(m.projectId) && hit(m.title)).slice(0, 8)
      .map((m) => ({ id: m.id, title: m.title, projectId: m.projectId })),
    deliverables: db.deliverables.filter((d) => visibleIds.has(d.projectId) && hit(d.title, d.description)).slice(0, 8)
      .map((d) => ({ id: d.id, title: d.title, projectId: d.projectId, state: d.state })),
    knowledge: listKnowledge(user, q).slice(0, 8).map((k) => ({ id: k.id, title: k.title, type: k.type })),
  };
}
export function analyticsBundle(user: User) {
  const db = loadDB();
  const projects = visibleProjects(db, user.id);
  const ids = new Set(projects.map((p) => p.id));
  const tasks = db.tasks.filter((t) => ids.has(t.projectId));
  const milestones = db.milestones.filter((m) => ids.has(m.projectId));
  const deliverables = db.deliverables.filter((d) => ids.has(d.projectId));
  const events = listActivity(user);
  return {
    metrics: analytics.dashboardMetrics(projects, tasks, milestones, deliverables),
    completionSeries: analytics.completionSeries(tasks),
    weeklyActivity: analytics.weeklyActivity(events as never),
    workload: analytics.workload(tasks).map((w) => ({ ...w, name: w.assigneeId === "unassigned" ? "Unassigned" : userName(db, w.assigneeId) })),
    projectProgress: analytics.projectProgressList(projects, tasks, milestones, deliverables),
    deliverableStates: ["not_submitted", "submitted", "under_review", "accepted", "revision_required"].map((s) => ({
      state: s, count: deliverables.filter((d) => d.state === s).length,
    })),
    milestonePerformance: milestones.map((m) => ({
      id: m.id, title: m.title, status: m.status, dueDate: m.dueDate,
      tasksDone: tasks.filter((t) => t.milestoneId === m.id && t.status === "completed").length,
      tasksTotal: tasks.filter((t) => t.milestoneId === m.id).length,
    })),
  };
}
export function dashboardBundle(user: User) {
  const db = loadDB();
  const projects = listProjects(user);
  const ids = new Set(projects.map((p) => p.id));
  const tasks = db.tasks.filter((t) => ids.has(t.projectId));
  const deliverables = db.deliverables.filter((d) => ids.has(d.projectId));
  const milestones = db.milestones.filter((m) => ids.has(m.projectId));
  const deps = db.taskDependencies.filter((d) => ids.has(d.projectId));
  const focus = projects.filter((p) => p.status === "active").slice(0, 3).map((p) => ({
    projectId: p.id, title: p.title,
    reality: realityCheck(p, tasks.filter((t) => t.projectId === p.id), milestones.filter((m) => m.projectId === p.id),
      deliverables.filter((d) => d.projectId === p.id), deps.filter((d) => d.projectId === p.id)),
  }));
  return {
    metrics: analytics.dashboardMetrics(projects as never, tasks, milestones, deliverables),
    projects, focus,
    upcoming: tasks.filter((t) => t.status !== "completed" && t.dueDate)
      .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || "")).slice(0, 8)
      .map((t) => ({ ...t, projectTitle: projects.find((p) => p.id === t.projectId)?.title, overdue: isOverdue(t.dueDate, false) })),
    activity: listActivity(user).slice(0, 12),
  };
}

// ---------- Uploads ----------
const ALLOWED_MIME = /^(image\/(png|jpeg|gif|webp|svg\+xml)|application\/pdf|text\/(plain|markdown|csv)|application\/(zip|json|msword|vnd\.openxmlformats-officedocument\..+))$/;
export async function saveUpload(user: User, file: File, opts: { projectId?: string; taskId?: string; deliverableId?: string }) {
  rateLimit(`upload:${user.id}`, 60, 3600_000);
  const db = loadDB();
  if (opts.projectId) { const { role } = getProject(db, opts.projectId, user); requireWrite(role); }
  const maxMB = ENTITLEMENTS[user.plan].maxFileMB;
  if (file.size > maxMB * 1024 * 1024) throw bad(`File exceeds the ${maxMB} MB limit for the ${user.plan} plan`);
  if (!ALLOWED_MIME.test(file.type)) throw bad(`File type "${file.type || "unknown"}" is not allowed`);
  const ext = path.extname(file.name).slice(0, 10).replace(/[^a-zA-Z0-9.]/g, "");
  const storageName = `${id()}${ext}`;
  await fs.promises.mkdir(uploadsDir(), { recursive: true });
  await fs.promises.writeFile(path.join(uploadsDir(), storageName), Buffer.from(await file.arrayBuffer()));
  const att = {
    id: id(), ownerId: user.id, projectId: opts.projectId, taskId: opts.taskId, deliverableId: opts.deliverableId,
    filename: path.basename(file.name).slice(0, 200), mime: file.type, size: file.size, storageName, createdAt: now(),
  };
  db.attachments.push(att);
  audit(user.id, "file.upload", att.id);
  await saveDB();
  return att;
}
export function getUpload(user: User, attachmentId: string) {
  const db = loadDB();
  const att = db.attachments.find((a) => a.id === attachmentId);
  if (!att) throw notFound("File not found");
  const allowed = att.ownerId === user.id ||
    (att.projectId && (() => { const p = db.projects.find((x) => x.id === att.projectId); return p && projectRole(db, p, user.id); })());
  if (!allowed) throw notFound("File not found");
  const filePath = path.join(uploadsDir(), att.storageName);
  if (!fs.existsSync(filePath)) throw notFound("File content missing");
  return { att, data: fs.readFileSync(filePath) };
}

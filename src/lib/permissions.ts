import { DB, Project, Role, User } from "./types";
import { notFound, forbidden } from "./auth";

export const roleRank: Record<Role, number> = { viewer: 1, member: 2, admin: 3, owner: 4 };
export const canWrite = (r: Role | null) => !!r && roleRank[r] >= 2;
export const canAdmin = (r: Role | null) => !!r && roleRank[r] >= 3;

export function workspaceRole(db: DB, workspaceId: string, userId: string): Role | null {
  const m = db.workspaceMembers.find((x) => x.workspaceId === workspaceId && x.userId === userId);
  return m ? m.role : null;
}
/** Effective role on a project, or null = no access (IDOR-safe: callers 404). */
export function projectRole(db: DB, project: Project, userId: string): Role | null {
  if (project.ownerId === userId) return "owner";
  const pm = db.projectMembers.find((x) => x.projectId === project.id && x.userId === userId);
  if (pm) return pm.role;
  if (project.workspaceId) return workspaceRole(db, project.workspaceId, userId);
  return null;
}
export function getProject(db: DB, projectId: string, user: User): { project: Project; role: Role } {
  const project = db.projects.find((p) => p.id === projectId);
  if (!project) throw notFound("Project not found");
  const role = projectRole(db, project, user.id);
  if (!role) throw notFound("Project not found"); // no existence leak
  return { project, role };
}
export function requireWrite(role: Role): void {
  if (!canWrite(role)) throw forbidden("Your role is read-only for this project");
}
export function visibleProjects(db: DB, userId: string): Project[] {
  return db.projects.filter((p) => projectRole(db, p, userId) !== null);
}
export function visibleWorkspaceIds(db: DB, userId: string): string[] {
  return db.workspaceMembers.filter((m) => m.userId === userId).map((m) => m.workspaceId);
}

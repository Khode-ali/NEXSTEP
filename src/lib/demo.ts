import { loadDB, saveDB, id, now } from "./store";
import { User } from "./types";
import { activity } from "./services";

const d = (offsetDays: number) => new Date(Date.now() + offsetDays * 86400_000).toISOString().slice(0, 10);

/** Explicit-load demo data: DEMO-badged, removable, never auto-mixed. */
export async function loadDemo(user: User) {
  const db = loadDB();
  if (db.projects.some((p) => p.ownerId === user.id && p.demo)) return { alreadyLoaded: true };
  const ws = { id: id(), name: "DEMO — Launch Studio", ownerId: user.id, demo: true, createdAt: now(), updatedAt: now() };
  db.workspaces.push(ws);
  db.workspaceMembers.push({ id: id(), workspaceId: ws.id, userId: user.id, role: "owner", createdAt: now() });

  const mkProject = (title: string, category: never, target: number, desc: string) => {
    const p = {
      id: id(), ownerId: user.id, workspaceId: ws.id, title: `DEMO — ${title}`, description: desc,
      category, status: "active" as const, priority: "high" as const, color: "#7C8CFF", tags: ["demo"],
      startDate: d(-21), targetDate: d(target), demo: true, createdAt: now(), updatedAt: now(),
    };
    db.projects.push(p);
    return p;
  };
  const p1 = mkProject("Launch a portfolio site", "software" as never, 30, "Demo project showing phases, dependencies, and proof of progress.");
  const p2 = mkProject("Prepare for computer engineering", "education" as never, 90, "Demo study project with milestones and deliverables.");

  const seed = (projectId: string, phases: [string, string, [string, string, number, string][]][]) => {
    let prevTask: string | null = null;
    phases.forEach(([phaseTitle, milestoneTitle, tasks], pi) => {
      const phase = { id: id(), projectId, title: phaseTitle, description: "", order: pi, createdAt: now() };
      db.phases.push(phase);
      const ms = {
        id: id(), projectId, phaseId: phase.id, title: milestoneTitle, description: "",
        dueDate: d(pi * 14 - 7), status: pi === 0 ? "completed" as const : "pending" as const,
        weight: 1, order: pi, completedAt: pi === 0 ? now() : undefined, createdAt: now(),
      };
      db.milestones.push(ms);
      tasks.forEach(([title, status, dueOffset, deliverableTitle], ti) => {
        const t = {
          id: id(), projectId, milestoneId: ms.id, phaseId: phase.id, title, description: "",
          status: status as never, priority: ti === 0 ? "high" as const : "medium" as const,
          assigneeId: user.id, dueDate: d(dueOffset), estimateMinutes: 240, actualMinutes: status === "completed" ? 210 : 0,
          labels: ["demo"], subtasks: [{ id: id(), title: "First step", done: status === "completed" }],
          expectedOutput: deliverableTitle, acceptanceCriteria: `${deliverableTitle} exists and is shareable.`,
          order: pi * 10 + ti, completedAt: status === "completed" ? new Date(Date.now() - (10 - pi * 3) * 86400_000).toISOString() : undefined,
          createdBy: user.id, createdAt: now(), updatedAt: now(),
        };
        db.tasks.push(t);
        if (prevTask) db.taskDependencies.push({ id: id(), projectId, taskId: t.id, dependsOnId: prevTask, createdAt: now() });
        prevTask = t.id;
        db.deliverables.push({
          id: id(), projectId, milestoneId: ms.id, taskId: t.id, title: deliverableTitle,
          description: "Demo deliverable", type: "document" as const,
          state: status === "completed" ? "accepted" as const : "not_submitted" as const,
          text: status === "completed" ? "Demo submission content." : undefined,
          submittedBy: status === "completed" ? user.id : undefined,
          submittedAt: status === "completed" ? now() : undefined,
          demo: true, createdAt: now(), updatedAt: now(),
        });
      });
    });
  };
  seed(p1.id, [
    ["Define", "Scope documented", [["Write product brief", "completed", -14, "Product brief"], ["Choose stack", "completed", -10, "Decision record"]]],
    ["Build", "Site live in staging", [["Build homepage", "in_progress", 3, "Staging URL"], ["Add projects section", "todo", 10, "Projects page"], ["Write case studies", "todo", 17, "Case study docs"]]],
    ["Launch", "Public launch", [["Deploy + announce", "backlog", 28, "Live URL"]]],
  ]);
  seed(p2.id, [
    ["Assess", "Diagnostic done", [["Diagnostic test", "completed", -7, "Diagnostic results"], ["Syllabus map", "completed", -5, "Syllabus map"]]],
    ["Learn", "Core topics covered", [["Calculus block", "in_progress", 14, "Solved problem set"], ["Physics block", "todo", 35, "Practice scores"]]],
  ]);
  db.knowledgeItems.push(
    { id: id(), ownerId: user.id, workspaceId: ws.id, projectId: p1.id, title: "DEMO — Decision: static site first", content: "Ship static, add CMS later if needed.", type: "decision", tags: ["demo"], demo: true, createdAt: now(), updatedAt: now() },
    { id: id(), ownerId: user.id, workspaceId: ws.id, projectId: p2.id, title: "DEMO — Study method note", content: "Active recall + timed practice beats re-reading.", type: "note", tags: ["demo", "study"], demo: true, createdAt: now(), updatedAt: now() },
  );
  activity(user.id, "demo_loaded", "Loaded DEMO data (removable in Settings)", { workspaceId: ws.id });
  await saveDB();
  return { loaded: true, projects: 2 };
}
export async function removeDemo(user: User) {
  const db = loadDB();
  const demoProjects = db.projects.filter((p) => p.ownerId === user.id && p.demo).map((p) => p.id);
  const demoWs = db.workspaces.filter((w) => w.ownerId === user.id && w.demo).map((w) => w.id);
  db.projects = db.projects.filter((p) => !demoProjects.includes(p.id));
  db.phases = db.phases.filter((x) => !demoProjects.includes(x.projectId));
  db.milestones = db.milestones.filter((x) => !demoProjects.includes(x.projectId));
  db.tasks = db.tasks.filter((x) => !demoProjects.includes(x.projectId));
  db.taskDependencies = db.taskDependencies.filter((x) => !demoProjects.includes(x.projectId));
  db.deliverables = db.deliverables.filter((x) => !demoProjects.includes(x.projectId));
  db.knowledgeItems = db.knowledgeItems.filter((k) => !k.demo || k.ownerId !== user.id);
  db.workspaces = db.workspaces.filter((w) => !demoWs.includes(w.id));
  db.workspaceMembers = db.workspaceMembers.filter((m) => !demoWs.includes(m.workspaceId));
  await saveDB();
  return { removed: demoProjects.length };
}
export const hasDemo = (user: User) => loadDB().projects.some((p) => p.ownerId === user.id && p.demo);

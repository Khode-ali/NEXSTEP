import { beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { resetStoreForTests, loadDB } from "@/lib/store";
import { registerUser, verifyPassword, createResetToken, resetPassword } from "@/lib/auth";
import * as svc from "@/lib/services";
import { deterministicPlan } from "@/lib/planner";
import type { User } from "@/lib/types";

let alice: User; let bob: User; let projectId: string;

beforeAll(async () => {
  resetStoreForTests(fs.mkdtempSync(path.join(os.tmpdir(), "nexstep-test-")));
  alice = await registerUser("Alice", "alice@example.com", "password123");
  bob = await registerUser("Bob", "bob@example.com", "password123");
});

describe("auth", () => {
  it("hashes passwords and rejects duplicates", async () => {
    expect(alice.passwordHash).not.toContain("password123");
    expect(verifyPassword("password123", alice.passwordHash)).toBe(true);
    expect(verifyPassword("wrong", alice.passwordHash)).toBe(false);
    await expect(registerUser("Alice2", "alice@example.com", "password123")).rejects.toThrow(/already exists/);
  });
  it("password reset tokens are single-use", async () => {
    const carol = await registerUser("Carol", "carol@example.com", "password123");
    const token = await createResetToken("carol@example.com");
    expect(token).toBeTruthy();
    await resetPassword(token!, "newpassword456");
    await expect(resetPassword(token!, "another789")).rejects.toThrow(/invalid or has expired/);
    const fresh = loadDB().users.find((u) => u.id === carol.id)!;
    expect(verifyPassword("newpassword456", fresh.passwordHash)).toBe(true);
  });
});

describe("§37 journey via services", () => {
  it("decompose -> approve -> project with phases/tasks/deps/deliverables", async () => {
    const plan = deterministicPlan({ goal: "Build and launch a portfolio site", category: "software", horizon: "3m", hoursPerWeek: 8 });
    const detail = await svc.approvePlan(alice, {
      goal: "Build and launch a portfolio site", category: "software", horizon: "3m",
      targetDate: new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10),
      plan, source: "planner",
    });
    projectId = detail.project.id;
    expect(detail.phases.length).toBeGreaterThanOrEqual(3);
    expect(detail.tasks.length).toBeGreaterThanOrEqual(8);
    expect(detail.dependencies.length).toBeGreaterThan(0);
    expect(detail.deliverables.length).toBeGreaterThan(0);
    expect(loadDB().roadmapVersions.some((v) => v.projectId === projectId)).toBe(true);
    expect(loadDB().users.find((u) => u.id === alice.id)!.onboarded).toBe(true);
  });
  it("task update unblocks downstream; cycle creation is rejected", async () => {
    const detail = svc.projectDetail(alice, projectId);
    const blocked = detail.tasks.find((t) => (t as Record<string, unknown>).blocked);
    expect(blocked).toBeTruthy();
    const blockerId = (blocked as unknown as { blockedBy: { id: string }[] }).blockedBy[0].id;
    await svc.updateTask(alice, blockerId, { status: "completed" });
    const after = svc.projectDetail(alice, projectId);
    const same = after.tasks.find((t) => t.id === blocked!.id) as unknown as { blocked: boolean };
    expect(same.blocked).toBe(false);
    const first = after.tasks[0]; const last = after.tasks.at(-1)!;
    await expect(svc.taskAction(alice, first.id, "dependency-add", { dependsOnId: last.id }))
      .rejects.toThrow(/Circular dependency prevented/);
  });
  it("deliverable submit -> review accept updates analytics", async () => {
    const items = svc.listDeliverables(alice, projectId);
    const d = items.find((x) => x.state === "not_submitted")!;
    await expect(svc.deliverableAction(alice, d.id, "submit", {})).rejects.toThrow(/proof must point/);
    const submitted = await svc.deliverableAction(alice, d.id, "submit", { url: "https://example.com/proof" });
    expect(submitted!.state).toBe("submitted");
    const accepted = await svc.deliverableAction(alice, d.id, "review", { decision: "accepted", note: "Confirmed live" });
    expect(accepted!.state).toBe("accepted");
    const analytics = svc.analyticsBundle(alice);
    expect(analytics.metrics.deliverablesAccepted).toBeGreaterThanOrEqual(1);
    expect(analytics.completionSeries).toHaveLength(14);
  });
  it("reality check + adaptive roadmap adjust writes version history", async () => {
    const detail = svc.projectDetail(alice, projectId);
    expect(detail.reality.insights.length).toBeGreaterThan(0);
    const before = svc.roadmapInfo(alice, projectId).versions.length;
    const r = await svc.roadmapAction(alice, projectId, "adjust", { days: 7 });
    expect(r.applied).toBe("adjust");
    const info = svc.roadmapInfo(alice, projectId);
    expect(info.versions.length).toBe(before + 1);
    expect(info.changes[0].description).toMatch(/user confirmation/);
    const cmp = svc.compareRoadmaps(alice, projectId, info.versions.at(-1)!.id, info.versions[0].id);
    expect(cmp.tasks.length).toBeGreaterThan(0);
  });
  it("intelligence without AI key is labeled deterministic and grounded", async () => {
    delete process.env.ANTHROPIC_API_KEY; delete process.env.AI_API_KEY;
    const r = await svc.intelligenceChat(alice, projectId, "What should I work on next?");
    expect(r.source).toBe("deterministic");
    expect(r.answer).toMatch(/Deterministic analysis/);
    const history = svc.intelligenceHistory(alice, projectId);
    expect(history.messages.length).toBe(2);
    expect(history.ai.configured).toBe(false);
  });
});

describe("isolation, IDOR, workspace roles", () => {
  it("second user cannot see or modify Alice's project (404, no leak)", async () => {
    expect(() => svc.projectDetail(bob, projectId)).toThrow(/Project not found/);
    const detail = svc.projectDetail(alice, projectId);
    const taskId = detail.tasks[0].id;
    await expect(svc.updateTask(bob, taskId, { title: "hacked" })).rejects.toThrow(/not found/i);
    expect(svc.listProjects(bob).some((p) => p.id === projectId)).toBe(false);
    expect(svc.searchAll(bob, "portfolio").projects).toHaveLength(0);
    expect(svc.listDeliverables(bob, projectId)).toHaveLength(0);
  });
  it("workspace invite flow + viewer read-only enforcement", async () => {
    const ws = await svc.createWorkspace(alice, "Team Alpha");
    const inv = await svc.workspaceAction(alice, ws!.id, "invite", { email: "bob@example.com", role: "viewer" }) as {
      invitation: { code: string }; emailSent: boolean;
    };
    expect(inv.emailSent).toBe(false); // honest: no mail provider
    const joined = await svc.acceptInvite(bob, inv.invitation.code);
    expect(joined.role).toBe("viewer");
    const shared = await svc.createProject(alice, { title: "Shared project", workspaceId: ws!.id });
    expect(svc.projectDetail(bob, shared.id).role).toBe("viewer");
    await expect(svc.createTask(bob, { projectId: shared.id, title: "Viewer task" }))
      .rejects.toThrow(/read-only/);
    // Promote to member -> can write
    await svc.workspaceAction(alice, ws!.id, "set-role", { userId: bob.id, role: "member" });
    const t = await svc.createTask(bob, { projectId: shared.id, title: "Member task" });
    expect(t.title).toBe("Member task");
    // Non-admin cannot invite
    await expect(svc.workspaceAction(bob, ws!.id, "invite", { email: "x@example.com", role: "member" }))
      .rejects.toThrow(/admins\/owners/);
  });
});

describe("entitlements, uploads, notifications, knowledge, calendar", () => {
  it("free plan project limit is enforced", async () => {
    const dave = await registerUser("Dave", "dave@example.com", "password123");
    for (let i = 0; i < 3; i++) await svc.createProject(dave, { title: `P${i}` });
    await expect(svc.createProject(dave, { title: "P4" })).rejects.toThrow(/limit reached/);
  });
  it("upload validation rejects bad types and oversize", async () => {
    const bad = new File(["MZ"], "evil.exe", { type: "application/x-msdownload" });
    await expect(svc.saveUpload(alice, bad, { projectId })).rejects.toThrow(/not allowed/);
    const ok = new File(["hello proof"], "proof.txt", { type: "text/plain" });
    const att = await svc.saveUpload(alice, ok, { projectId });
    const got = svc.getUpload(alice, att.id);
    expect(got.data.toString()).toContain("hello proof");
    expect(() => svc.getUpload(bob, att.id)).toThrow(/not found/i);
  });
  it("notifications are generated from real overdue dates", async () => {
    const p = await svc.createProject(alice, { title: "Deadline project" }).catch(() => null);
    const target = p || svc.listProjects(alice)[0];
    await svc.createTask(alice, {
      projectId: target.id, title: "Overdue thing", assigneeId: alice.id,
      dueDate: new Date(Date.now() - 86400_000).toISOString().slice(0, 10),
    });
    const notifs = await svc.listNotifications(alice);
    expect(notifs.items.some((n) => n.type === "overdue")).toBe(true);
    const after = await svc.notificationAction(alice, "read-all");
    expect(after.unread).toBe(0);
  });
  it("knowledge + calendar CRUD with isolation", async () => {
    const item = await svc.createKnowledge(alice, { title: "Decision: use Postgres", content: "RLS matters", type: "decision", tags: ["db"] });
    expect(svc.listKnowledge(alice, "postgres")).toHaveLength(1);
    expect(svc.listKnowledge(bob, "postgres")).toHaveLength(0);
    await svc.updateKnowledge(alice, item.id, { title: "Decision: Postgres + RLS" });
    expect(svc.listKnowledge(alice, "RLS")[0].title).toContain("RLS");
    const ev = await svc.createEvent(alice, {
      title: "Review", startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    const cal = svc.calendarData(alice, "0000-01-01", "9999-12-31");
    expect(cal.events.some((e) => e.id === ev.id)).toBe(true);
    expect(svc.calendarData(bob, "0000-01-01", "9999-12-31").events.some((e) => e.id === ev.id)).toBe(false);
    await svc.updateEvent(alice, ev.id, {}, true);
  });
});

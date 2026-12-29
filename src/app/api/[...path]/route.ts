import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiError, bad, clearCookie, createResetToken, createSession, destroySession, hashPassword,
  publicUser, rateLimit, registerUser, requireUser, resetPassword, sessionCookie,
  tokenFromRequest, unauthorized, verifyPassword,
} from "@/lib/auth";
import { loadDB, saveDB, now } from "@/lib/store";
import * as svc from "@/lib/services";
import { aiStatus } from "@/lib/ai";
import { ENTITLEMENTS, PLAN_INFO } from "@/lib/entitlements";
import { hasDemo, loadDemo, removeDemo } from "@/lib/demo";
import { CATEGORIES } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const email = z.string().email().max(200);
const password = z.string().min(8, "Password must be at least 8 characters").max(200);
const category = z.enum(CATEGORIES as [string, ...string[]]).optional();
const priority = z.enum(["low", "medium", "high", "urgent"]).optional();

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers });
}
async function body(req: NextRequest): Promise<Record<string, unknown>> {
  try { return (await req.json()) as Record<string, unknown>; } catch { return {}; }
}
function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) throw bad(r.error.issues.map((i) => i.message).join("; "));
  return r.data;
}

async function handle(req: NextRequest, path: string[]): Promise<NextResponse> {
  const method = req.method;
  const [a, b, c] = path;
  const q = req.nextUrl.searchParams;

  // ---- Auth ----
  if (a === "auth") {
    if (b === "signup" && method === "POST") {
      rateLimit("auth:signup", 10, 3600_000);
      const input = parse(z.object({ name: z.string().min(1).max(100), email, password }), await body(req));
      const user = await registerUser(input.name, input.email, input.password);
      svc.audit(user.id, "auth.signup");
      const token = await createSession(user.id, req.headers.get("user-agent") || undefined);
      return json({ user: publicUser(user), emailVerification: "unverified — mail provider not configured; local use is not blocked" }, 201, { "Set-Cookie": sessionCookie(token) });
    }
    if (b === "signin" && method === "POST") {
      rateLimit("auth:signin", 20, 900_000);
      const input = parse(z.object({ email, password: z.string().min(1).max(200) }), await body(req));
      const db = loadDB();
      const user = db.users.find((u) => u.email === input.email.trim().toLowerCase());
      if (!user || !verifyPassword(input.password, user.passwordHash)) throw unauthorized("Invalid email or password");
      if (user.disabled) throw unauthorized("This account is disabled");
      const token = await createSession(user.id, req.headers.get("user-agent") || undefined);
      return json({ user: publicUser(user) }, 200, { "Set-Cookie": sessionCookie(token) });
    }
    if (b === "signout" && method === "POST") {
      const token = tokenFromRequest(req);
      if (token) await destroySession(token);
      return json({ ok: true }, 200, { "Set-Cookie": clearCookie });
    }
    if (b === "me" && method === "GET") {
      const user = requireUser(req);
      return json({ user: publicUser(user), ai: aiStatus(), entitlements: ENTITLEMENTS[user.plan], hasDemo: hasDemo(user) });
    }
    if (b === "forgot" && method === "POST") {
      rateLimit("auth:forgot", 5, 3600_000);
      const input = parse(z.object({ email }), await body(req));
      const token = await createResetToken(input.email);
      const devLink = token && (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEV_RESET_LINK === "1")
        ? `/reset?token=${token}` : undefined;
      return json({
        ok: true,
        message: "If an account exists for that email, a reset link was created. Email delivery requires a mail provider (not configured).",
        ...(devLink ? { devResetLink: devLink, devNote: "Development only: no email was sent." } : {}),
      });
    }
    if (b === "reset" && method === "POST") {
      rateLimit("auth:reset", 10, 3600_000);
      const input = parse(z.object({ token: z.string().min(10), password }), await body(req));
      await resetPassword(input.token, input.password);
      return json({ ok: true });
    }
    if (b === "verify-resend" && method === "POST") {
      const user = requireUser(req);
      return json({
        emailVerified: user.emailVerified, emailSent: false,
        message: "Email verification requires a mail provider, which is not configured. Your account remains usable locally and is labeled unverified.",
      });
    }
    throw bad("Unknown auth endpoint");
  }

  // Everything below requires auth.
  const user = requireUser(req);
  const isMultipart = (req.headers.get("content-type") || "").includes("multipart/form-data");
  const data = method === "GET" || method === "DELETE" || isMultipart ? {} : await body(req).catch(() => ({}));

  if (a === "bootstrap" && method === "GET") {
    return json({
      user: publicUser(user), ai: aiStatus(), entitlements: ENTITLEMENTS[user.plan],
      plans: PLAN_INFO, hasDemo: hasDemo(user),
      workspaces: svc.listWorkspaces(user), dashboard: svc.dashboardBundle(user),
    });
  }
  if (a === "dashboard" && method === "GET") return json(svc.dashboardBundle(user));
  if (a === "analytics" && method === "GET") return json(svc.analyticsBundle(user));
  if (a === "search" && method === "GET") return json(svc.searchAll(user, q.get("q") || ""));
  if (a === "activity" && method === "GET")
    return json({ items: svc.listActivity(user, q.get("projectId") || undefined, q.get("type") || undefined) });
  if (a === "notifications") {
    if (method === "GET") return json(await svc.listNotifications(user));
    if (method === "POST") return json(await svc.notificationAction(user, String(data.action), data.id as string));
  }
  if (a === "decompose") {
    if (b === "approve" && method === "POST") {
      const input = parse(z.object({
        goal: z.string().min(3).max(2000), category: category.default("other"), horizon: z.string().max(50).default("none"),
        targetDate: z.string().optional(), resources: z.string().max(2000).optional(),
        plan: z.unknown(), source: z.enum(["ai", "planner"]).default("planner"),
        workspaceId: z.string().optional(), projectTitle: z.string().max(200).optional(),
      }), data);
      return json(await svc.approvePlan(user, input as never), 201);
    }
    if (b === "regenerate-phase" && method === "POST") {
      const input = parse(z.object({
        goal: z.string().min(3).max(2000), category: category.default("other"), horizon: z.string().max(50).default("none"),
        resources: z.string().max(2000).optional(), phaseTitle: z.string().min(1).max(200), useAi: z.boolean().optional(),
      }), data);
      return json(await svc.regeneratePhase(user, input as never));
    }
    if (method === "POST") {
      const input = parse(z.object({
        goal: z.string().min(3).max(2000), category: category.default("other"), horizon: z.string().max(50).default("none"),
        targetDate: z.string().optional(), resources: z.string().max(2000).optional(),
        hoursPerWeek: z.number().min(0).max(100).optional(), useAi: z.boolean().optional(),
      }), data);
      return json(await svc.decompose(user, input as never));
    }
  }
  if (a === "projects") {
    if (!b && method === "GET") return json({ projects: svc.listProjects(user) });
    if (!b && method === "POST") {
      const input = parse(z.object({
        title: z.string().min(1).max(200), description: z.string().max(5000).optional(),
        category, priority, workspaceId: z.string().optional(), color: z.string().max(20).optional(),
        tags: z.array(z.string().max(50)).max(20).optional(),
        startDate: z.string().optional(), targetDate: z.string().optional(),
      }), data);
      return json(await svc.createProject(user, input as never), 201);
    }
    if (b && !c && method === "GET") return json(svc.projectDetail(user, b));
    if (b && !c && method === "PATCH") return json(await svc.updateProject(user, b, data as never));
    if (b && c === "action" && method === "POST")
      return json(await svc.projectAction(user, b, String(data.action), data));
    if (b && c === "intelligence" && method === "GET") return json(svc.intelligenceHistory(user, b));
    if (b && c === "intelligence" && method === "POST") {
      const input = parse(z.object({ question: z.string().min(2).max(2000) }), data);
      return json(await svc.intelligenceChat(user, b, input.question));
    }
    if (b && c === "roadmap" && method === "GET") {
      if (q.get("compareA") && q.get("compareB"))
        return json(svc.compareRoadmaps(user, b, q.get("compareA")!, q.get("compareB")!));
      return json(svc.roadmapInfo(user, b));
    }
    if (b && c === "roadmap" && method === "POST")
      return json(await svc.roadmapAction(user, b, String(data.action), data));
  }
  if (a === "phases") {
    if (!b && method === "POST") return json(await svc.createPhase(user, parse(z.object({ projectId: z.string(), title: z.string().min(1).max(200), description: z.string().max(2000).optional() }), data)), 201);
    if (b && method === "PATCH") return json(await svc.updatePhase(user, b, data as never));
    if (b && method === "DELETE") return json(await svc.updatePhase(user, b, {}, true));
  }
  if (a === "milestones") {
    if (!b && method === "POST") return json(await svc.createMilestone(user, data as never), 201);
    if (b && method === "PATCH") return json(await svc.updateMilestone(user, b, data as never));
    if (b && method === "DELETE") return json(await svc.updateMilestone(user, b, {}, true));
  }
  if (a === "tasks") {
    if (!b && method === "POST") {
      const input = parse(z.object({
        projectId: z.string(), title: z.string().min(1).max(300), description: z.string().max(5000).optional(),
        status: z.enum(["backlog", "todo", "in_progress", "blocked", "in_review", "completed"]).optional(),
        priority, milestoneId: z.string().optional(), phaseId: z.string().optional(),
        assigneeId: z.string().optional(), dueDate: z.string().optional(),
        estimateMinutes: z.number().min(0).max(100000).optional(),
        labels: z.array(z.string().max(50)).max(20).optional(),
        expectedOutput: z.string().max(500).optional(), acceptanceCriteria: z.string().max(1000).optional(),
      }), data);
      return json(await svc.createTask(user, input as never), 201);
    }
    if (b && !c && method === "PATCH") return json(await svc.updateTask(user, b, data as never));
    if (b && !c && method === "DELETE") return json(await svc.updateTask(user, b, {}, true));
    if (b && c === "action" && method === "POST") return json(await svc.taskAction(user, b, String(data.action), data));
  }
  if (a === "deliverables") {
    if (!b && method === "GET") return json({ items: svc.listDeliverables(user, q.get("projectId") || undefined) });
    if (!b && method === "POST") {
      const input = parse(z.object({
        projectId: z.string(), title: z.string().min(1).max(300), description: z.string().max(5000).optional(),
        type: z.enum(["file", "image", "document", "url", "github", "website", "text", "video", "other"]).optional(),
        milestoneId: z.string().optional(), taskId: z.string().optional(),
        url: z.string().max(2000).optional(), text: z.string().max(20000).optional(),
        fileId: z.string().optional(), notes: z.string().max(2000).optional(),
      }), data);
      return json(await svc.createDeliverable(user, input as never), 201);
    }
    if (b && !c && method === "PATCH") return json(await svc.updateDeliverable(user, b, data as never));
    if (b && !c && method === "DELETE") return json(await svc.updateDeliverable(user, b, {}, true));
    if (b && c === "action" && method === "POST") return json(await svc.deliverableAction(user, b, String(data.action), data));
  }
  if (a === "calendar") {
    if (!b && method === "GET") return json(svc.calendarData(user, q.get("from") || "0000-01-01", q.get("to") || "9999-12-31"));
    if (!b && method === "POST") return json(await svc.createEvent(user, data as never), 201);
    if (b && method === "PATCH") return json(await svc.updateEvent(user, b, data));
    if (b && method === "DELETE") return json(await svc.updateEvent(user, b, {}, true));
  }
  if (a === "knowledge") {
    if (!b && method === "GET") return json({ items: svc.listKnowledge(user, q.get("q") || undefined, q.get("type") || undefined, q.get("projectId") || undefined), searchMode: "lexical (keyword) — semantic search is not implemented" });
    if (!b && method === "POST") return json(await svc.createKnowledge(user, data), 201);
    if (b && method === "PATCH") return json(await svc.updateKnowledge(user, b, data));
    if (b && method === "DELETE") return json(await svc.updateKnowledge(user, b, {}, true));
  }
  if (a === "workspaces") {
    if (!b && method === "GET") return json({ items: svc.listWorkspaces(user) });
    if (!b && method === "POST") {
      const input = parse(z.object({ name: z.string().min(1).max(120) }), data);
      return json(await svc.createWorkspace(user, input.name), 201);
    }
    if (b === "accept-invite" && method === "POST") {
      const input = parse(z.object({ code: z.string().min(4).max(40) }), data);
      return json(await svc.acceptInvite(user, input.code));
    }
    if (b && c === "action" && method === "POST") return json(await svc.workspaceAction(user, b, String(data.action), data));
  }
  if (a === "uploads") {
    if (!b && method === "POST") {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) throw bad("No file provided");
      const att = await svc.saveUpload(user, file, {
        projectId: (form.get("projectId") as string) || undefined,
        taskId: (form.get("taskId") as string) || undefined,
        deliverableId: (form.get("deliverableId") as string) || undefined,
      });
      return json(att, 201);
    }
    if (b && method === "GET") {
      const { att, data: bytes } = svc.getUpload(user, b);
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "Content-Type": att.mime,
          "Content-Disposition": `attachment; filename="${att.filename.replace(/"/g, "")}"`,
          "Content-Length": String(bytes.length),
        },
      });
    }
  }
  if (a === "settings") {
    const db = loadDB();
    if (method === "GET") {
      return json({
        user: publicUser(user), ai: aiStatus(), entitlements: ENTITLEMENTS[user.plan], plans: PLAN_INFO,
        hasDemo: hasDemo(user),
        sessions: db.sessions.filter((s) => s.userId === user.id).map((s) => ({ id: s.id, createdAt: s.createdAt, expiresAt: s.expiresAt, userAgent: s.userAgent })),
        billing: { configured: false, status: "not_configured", note: "No payment provider is configured. Plan changes require billing setup; nothing has been charged." },
        emailDelivery: { configured: false, note: "Verification/reset/invite emails require a mail provider." },
      });
    }
    if (method === "PATCH") {
      if (typeof data.name === "string" && data.name.trim()) user.name = data.name.trim().slice(0, 100);
      if (typeof data.avatarFileId === "string") user.avatarFileId = data.avatarFileId;
      if (data.prefs && typeof data.prefs === "object")
        user.prefs = { ...user.prefs, ...(data.prefs as object) };
      if (typeof data.onboarded === "boolean") user.onboarded = data.onboarded;
      user.updatedAt = now();
      await saveDB();
      return json({ user: publicUser(user) });
    }
    if (b === "action" && method === "POST") {
      const action = String(data.action);
      if (action === "change-password") {
        const input = parse(z.object({ currentPassword: z.string().min(1), newPassword: password }), data);
        if (!verifyPassword(input.currentPassword, user.passwordHash)) throw bad("Current password is incorrect");
        user.passwordHash = hashPassword(input.newPassword);
        user.updatedAt = now();
        const token = tokenFromRequest(req);
        db.sessions = db.sessions.filter((s) => s.userId !== user.id);
        await saveDB();
        const newToken = await createSession(user.id, req.headers.get("user-agent") || undefined);
        void token;
        return json({ ok: true, note: "Other sessions were signed out." }, 200, { "Set-Cookie": sessionCookie(newToken) });
      }
      if (action === "revoke-session") {
        db.sessions = db.sessions.filter((s) => !(s.id === data.sessionId && s.userId === user.id));
        await saveDB();
        return json({ ok: true });
      }
      if (action === "demo-load") return json(await loadDemo(user));
      if (action === "demo-remove") return json(await removeDemo(user));
      if (action === "upgrade") {
        throw new ApiError(501, "Billing is not configured — no payment was taken and your plan was not changed. Configure a payment provider (see ENVIRONMENT.md) to enable upgrades.");
      }
      if (action === "delete-account") {
        const input = parse(z.object({ password: z.string().min(1), confirm: z.literal("DELETE") }), data);
        if (!verifyPassword(input.password, user.passwordHash)) throw bad("Password is incorrect");
        const myProjects = db.projects.filter((p) => p.ownerId === user.id).map((p) => p.id);
        db.projects = db.projects.filter((p) => p.ownerId !== user.id);
        db.phases = db.phases.filter((x) => !myProjects.includes(x.projectId));
        db.milestones = db.milestones.filter((x) => !myProjects.includes(x.projectId));
        db.tasks = db.tasks.filter((x) => !myProjects.includes(x.projectId));
        db.taskDependencies = db.taskDependencies.filter((x) => !myProjects.includes(x.projectId));
        db.deliverables = db.deliverables.filter((x) => !myProjects.includes(x.projectId));
        db.knowledgeItems = db.knowledgeItems.filter((x) => x.ownerId !== user.id);
        db.calendarEvents = db.calendarEvents.filter((x) => x.ownerId !== user.id);
        db.notifications = db.notifications.filter((x) => x.userId !== user.id);
        db.workspaceMembers = db.workspaceMembers.filter((x) => x.userId !== user.id);
        db.projectMembers = db.projectMembers.filter((x) => x.userId !== user.id);
        db.sessions = db.sessions.filter((x) => x.userId !== user.id);
        db.users = db.users.filter((x) => x.id !== user.id);
        svc.audit(user.id, "account.delete");
        await saveDB();
        return json({ deleted: true }, 200, { "Set-Cookie": clearCookie });
      }
      throw bad(`Unknown settings action: ${action}`);
    }
  }
  throw bad(`Unknown endpoint: /api/${path.join("/")}`);
}

async function dispatch(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  try {
    const { path } = await ctx.params;
    return await handle(req, path);
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    console.error("API error", e);
    return json({ error: "Something went wrong on the server. The error was logged; no data was silently discarded." }, 500);
  }
}
export const GET = dispatch;
export const POST = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;

export type ID = string;
export type Plan = "free" | "pro" | "team";
export type Role = "owner" | "admin" | "member" | "viewer";
export type Category = "education" | "career" | "business" | "software" | "personal" | "research" | "creative" | "other";
export type ProjectStatus = "active" | "paused" | "completed" | "archived";
export type Priority = "low" | "medium" | "high" | "urgent";
export type TaskStatus = "backlog" | "todo" | "in_progress" | "blocked" | "in_review" | "completed";
export type MilestoneStatus = "pending" | "in_progress" | "completed" | "missed";
export type DeliverableType = "file" | "image" | "document" | "url" | "github" | "website" | "text" | "video" | "other";
export type DeliverableState = "not_submitted" | "submitted" | "under_review" | "accepted" | "revision_required";
export type KnowledgeType = "note" | "document" | "link" | "reference" | "research" | "decision" | "technical";

export interface Preferences {
  theme: "dark" | "light" | "system";
  language: "en" | "fa";
  timezone: string;
  dateFormat: "iso" | "us" | "eu";
  timeFormat: "24h" | "12h";
  weekStart: 0 | 1 | 6;
  notifyDeadlines: boolean;
  notifyAssignments: boolean;
  notifyReviews: boolean;
  notifyInvites: boolean;
  emailNotifications: boolean;
}
export const defaultPrefs = (): Preferences => ({
  theme: "dark", language: "en", timezone: "UTC", dateFormat: "iso", timeFormat: "24h", weekStart: 1,
  notifyDeadlines: true, notifyAssignments: true, notifyReviews: true, notifyInvites: true, emailNotifications: false,
});

export interface User {
  id: ID; name: string; email: string; passwordHash: string;
  avatarFileId?: ID; emailVerified: boolean; plan: Plan; disabled?: boolean;
  onboarded: boolean; prefs: Preferences; createdAt: string; updatedAt: string;
}
export interface Session { id: ID; userId: ID; tokenHash: string; createdAt: string; expiresAt: string; userAgent?: string }
export interface PasswordReset { id: ID; userId: ID; tokenHash: string; expiresAt: string; usedAt?: string }

export interface Workspace { id: ID; name: string; ownerId: ID; demo?: boolean; createdAt: string; updatedAt: string }
export interface WorkspaceMember { id: ID; workspaceId: ID; userId: ID; role: Role; createdAt: string }
export interface Invitation {
  id: ID; workspaceId: ID; email: string; role: Role; code: string; invitedBy: ID;
  status: "pending" | "accepted" | "revoked"; createdAt: string; expiresAt: string;
}

export interface Goal {
  id: ID; userId: ID; projectId?: ID; text: string; category: Category; horizon: string;
  targetDate?: string; resources?: string; summary?: string; outcome?: string;
  assumptions: string[]; missingInfo: string[]; challenges: string[]; source: "ai" | "planner" | "manual";
  createdAt: string;
}
export interface Project {
  id: ID; ownerId: ID; workspaceId?: ID; goalId?: ID; title: string; description: string;
  category: Category; status: ProjectStatus; priority: Priority; color: string; tags: string[];
  startDate?: string; targetDate?: string; demo?: boolean; createdAt: string; updatedAt: string;
}
export interface ProjectMember { id: ID; projectId: ID; userId: ID; role: Role; createdAt: string }
export interface Phase { id: ID; projectId: ID; title: string; description: string; order: number; startDate?: string; endDate?: string; createdAt: string }
export interface Milestone {
  id: ID; projectId: ID; phaseId?: ID; title: string; description: string;
  dueDate?: string; status: MilestoneStatus; weight: number; order: number; completedAt?: string; createdAt: string;
}
export interface Subtask { id: ID; title: string; done: boolean }
export interface Task {
  id: ID; projectId: ID; milestoneId?: ID; phaseId?: ID; title: string; description: string;
  status: TaskStatus; priority: Priority; assigneeId?: ID; dueDate?: string;
  estimateMinutes?: number; actualMinutes: number; labels: string[]; subtasks: Subtask[];
  expectedOutput?: string; acceptanceCriteria?: string; resources?: string;
  order: number; completedAt?: string; createdBy: ID; createdAt: string; updatedAt: string;
}
export interface TaskDependency { id: ID; projectId: ID; taskId: ID; dependsOnId: ID; createdAt: string }
export interface Deliverable {
  id: ID; projectId: ID; milestoneId?: ID; taskId?: ID; title: string; description: string;
  type: DeliverableType; state: DeliverableState; url?: string; text?: string; fileId?: ID;
  notes?: string; submittedBy?: ID; submittedAt?: string; demo?: boolean; createdAt: string; updatedAt: string;
}
export interface DeliverableReview {
  id: ID; deliverableId: ID; reviewerId: ID; decision: "accepted" | "revision_required" | "comment";
  note: string; aiAssessment: boolean; createdAt: string;
}
export interface Comment { id: ID; projectId: ID; taskId?: ID; authorId: ID; body: string; createdAt: string }
export interface Attachment {
  id: ID; ownerId: ID; projectId?: ID; taskId?: ID; deliverableId?: ID;
  filename: string; mime: string; size: number; storageName: string; createdAt: string;
}
export interface KnowledgeItem {
  id: ID; ownerId: ID; workspaceId?: ID; projectId?: ID; title: string; content: string;
  type: KnowledgeType; url?: string; tags: string[]; demo?: boolean; createdAt: string; updatedAt: string;
}
export interface ActivityEvent {
  id: ID; actorId: ID; workspaceId?: ID; projectId?: ID; type: string; title: string;
  resourceType?: string; resourceId?: ID; metadata?: Record<string, unknown>; createdAt: string;
}
export interface Notification {
  id: ID; userId: ID; type: string; title: string; body: string; link?: string;
  read: boolean; dedupeKey?: string; createdAt: string;
}
export interface RoadmapVersion {
  id: ID; projectId: ID; label: string; authorId: ID; snapshot: RoadmapSnapshot; createdAt: string;
}
export interface RoadmapSnapshot {
  phases: { id: ID; title: string; order: number }[];
  milestones: { id: ID; title: string; dueDate?: string; status: string }[];
  tasks: { id: ID; title: string; status: string; dueDate?: string; priority: string }[];
  targetDate?: string;
}
export interface RoadmapChange { id: ID; projectId: ID; versionId: ID; description: string; createdAt: string }
export interface AiConversation { id: ID; userId: ID; projectId?: ID; title: string; createdAt: string; updatedAt: string }
export interface AiMessage {
  id: ID; conversationId: ID; role: "user" | "assistant"; content: string;
  provider?: string; model?: string; promptTemplate?: string; createdAt: string;
}
export interface AiUsage {
  id: ID; userId: ID; provider: string; model: string; template: string;
  inputTokens?: number; outputTokens?: number; costUsd?: number; latencyMs: number;
  status: "ok" | "error" | "unavailable"; createdAt: string;
}
export interface CalendarEvent {
  id: ID; ownerId: ID; workspaceId?: ID; projectId?: ID; title: string; description: string;
  startsAt: string; endsAt: string; allDay: boolean; createdAt: string; updatedAt: string;
}
export interface AuditLog { id: ID; actorId?: ID; action: string; resource?: string; createdAt: string }

export interface DB {
  users: User[]; sessions: Session[]; passwordResets: PasswordReset[];
  workspaces: Workspace[]; workspaceMembers: WorkspaceMember[]; invitations: Invitation[];
  goals: Goal[]; projects: Project[]; projectMembers: ProjectMember[];
  phases: Phase[]; milestones: Milestone[]; tasks: Task[]; taskDependencies: TaskDependency[];
  deliverables: Deliverable[]; deliverableReviews: DeliverableReview[]; comments: Comment[];
  attachments: Attachment[]; knowledgeItems: KnowledgeItem[]; activityEvents: ActivityEvent[];
  notifications: Notification[]; roadmapVersions: RoadmapVersion[]; roadmapChanges: RoadmapChange[];
  aiConversations: AiConversation[]; aiMessages: AiMessage[]; aiUsage: AiUsage[];
  calendarEvents: CalendarEvent[]; auditLogs: AuditLog[];
}
export const emptyDB = (): DB => ({
  users: [], sessions: [], passwordResets: [], workspaces: [], workspaceMembers: [], invitations: [],
  goals: [], projects: [], projectMembers: [], phases: [], milestones: [], tasks: [], taskDependencies: [],
  deliverables: [], deliverableReviews: [], comments: [], attachments: [], knowledgeItems: [],
  activityEvents: [], notifications: [], roadmapVersions: [], roadmapChanges: [],
  aiConversations: [], aiMessages: [], aiUsage: [], calendarEvents: [], auditLogs: [],
});

export const CATEGORIES: Category[] = ["education", "career", "business", "software", "personal", "research", "creative", "other"];
export const TASK_STATUSES: TaskStatus[] = ["backlog", "todo", "in_progress", "blocked", "in_review", "completed"];
export const PRIORITIES: Priority[] = ["low", "medium", "high", "urgent"];
export const DELIVERABLE_TYPES: DeliverableType[] = ["file", "image", "document", "url", "github", "website", "text", "video", "other"];
export const KNOWLEDGE_TYPES: KnowledgeType[] = ["note", "document", "link", "reference", "research", "decision", "technical"];

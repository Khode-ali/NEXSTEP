# NEXSTEP — Database Schema

Two persistence paths, one domain model:

1. **Local mode (tested default):** persistent JSON store at `.data/db.json` (atomic rename writes, in-process write queue) + private files under `.data/uploads/`. Single-instance; back up `.data/`. Accessed only through `src/lib/store.ts` + `src/lib/services.ts` — the repository seam.
2. **Supabase/Postgres (production path, [VERIFY]):** `supabase/migrations/0001_nexstep.sql` creates all 27 tables below with UUID PKs, FKs, indexes, unique constraints, `created_at`/`updated_at`, soft-delete (`deleted_at`) where appropriate, RLS enabled with owner/workspace policies, and private storage bucket policies. `supabase/seed.sql` is development-only demo data. Untested against a live Supabase project — apply and verify RLS with multiple users before production use.

## Tables (§24)
| # | Table | Purpose / key relations |
|---|---|---|
| 1 | profiles | 1:1 auth user; name, avatar, email-verified state, plan |
| 2 | workspaces | team container; owner |
| 3 | workspace_members | workspace × user, role owner/admin/member/viewer, unique pair |
| 4 | workspace_invitations | pending invites, token hash, role, expiry, status |
| 5 | projects | workspace?, owner, category, status, priority, dates, color, tags, archived |
| 6 | project_members | project × user (collaborators beyond workspace) |
| 7 | goals | source goal text, category, horizon, interpretation |
| 8 | phases | project phases, order, dates |
| 9 | milestones | phase?, due date, status, weight |
| 10 | tasks | milestone?, status (6), priority (4), assignee, estimate/actual minutes, due, labels, order |
| 11 | task_dependencies | task → depends_on (finish-to-start), unique pair, no self |
| 12 | subtasks | task checklist items |
| 13 | deliverables | project/milestone/task, 9 types, 5 states, file or URL or text |
| 14 | deliverable_reviews | reviewer, decision, note, AI-assessment flag |
| 15 | comments | task/project comments |
| 16 | attachments | uploaded file metadata (private storage path, size, mime) |
| 17 | knowledge_items | note/document/link/decision/reference, tags, project? |
| 18 | activity_events | actor, type, resource, metadata |
| 19 | notifications | user, type, title/body, read state, link |
| 20 | roadmap_versions | project snapshot + label + author |
| 21 | roadmap_changes | version, change description, before/after summary |
| 22 | ai_conversations | user, project? context scope |
| 23 | ai_messages | role, content, provider/model, prompt version |
| 24 | ai_usage_records | provider, model, tokens/cost when returned, latency, status |
| 25 | user_preferences | theme, language, timezone, date/time format, week start, notification prefs |
| 26 | subscriptions | plan free/pro/team, status, provider refs (no fake billing) |
| 27 | audit_logs | actor, action, resource, ip-ish metadata, timestamp |

Plus local-mode-only: `sessions`, `password_resets`, `calendar_events` (events fold into the model above in Postgres via a future migration note in the SQL file header; locally first-class).

## Access model
- Personal data: owner only.
- Workspace data: members by role — viewer read-only; member create/edit own+shared work; admin manage members/projects; owner everything incl. delete workspace.
- Project access = project owner OR workspace member (project in workspace) OR project member. Enforced server-side in `permissions.ts`; mirrored by RLS policies in SQL.
- Files: private; download only via authorized route (local) / signed URLs (Supabase).

## Progress model (transparent, §18)
Weights: task weight = priority weight (low 1, medium 2, high 3, urgent 5) × estimate factor (clamped). Milestone progress = weighted tasks + accepted deliverables. Overall project progress = 50% weighted task completion + 25% milestone completion + 25% accepted-deliverable ratio (components with no items are excluded and weights renormalized; formula shown in UI). Task %, milestone %, deliverable % always displayed distinctly from overall.

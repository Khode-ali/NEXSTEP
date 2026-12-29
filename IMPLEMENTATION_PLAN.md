# NEXSTEP — Implementation Plan

Phases per §38. Each phase: build → typecheck/lint/tests → update DEVELOPMENT_STATUS.md. Acceptance = §37 journey + §40 quality gate.

## Phase 1 — Foundation
Next 15 App Router, TS strict, Tailwind 3, design tokens (§4.2 palette, dark default + light + system), Inter/Vazirmatn via Fontsource, folder structure, shared UI components, security headers, lint config.
**Done when:** app shell renders, tokens applied, build passes.

## Phase 2 — Auth & data foundation
Local store + repository seam, scrypt auth, sessions, signup/signin/signout/password reset, email-verification state modeled honestly, protected routes, Supabase migrations (27 tables + RLS + storage policies) + seed, `.env.example`.
**Done when:** auth flows + isolation tests pass; SQL reviewed.

## Phase 3 — Main UI
Landing (§6, honest copy, labeled demo preview), app shell (sidebar/bottom-nav), dashboard (real metrics), projects page, responsive, skeletons/empty/error states, en/fa dictionaries + RTL.
**Done when:** navigation complete, no dead links.

## Phase 4 — Project management
Projects CRUD/archive/restore/duplicate/invite; list/kanban(drag)/timeline/calendar/roadmap views; filter/sort. Tasks: 6 statuses, 4 priorities, subtasks, dependencies, comments, attachments, labels, estimates, actual time, assignee, activity. Milestones/phases. Calendar month/week/day/agenda + events. Dependency engine: cycle prevention, blocked auto-status, SVG graph, downstream impact, deadline-change proposals with confirmation.
**Done when:** CRUD + dependency tests pass.

## Phase 5 — Goal decomposer
Onboarding 7 steps → analysis → editable plan review → approve/save. Deterministic category-aware planner (labeled) + AI generation when configured (structured JSON, Zod-validated). Edit/add/remove/reorder/regenerate-section.
**Done when:** §37 steps 2–10 work end-to-end without a key.

## Phase 6 — Evidence system
Deliverables: 9 types, 5 states, validated private uploads, authorized download, review workflow, user-confirm + optional labeled AI review, dashboard/gallery + stats.
**Done when:** submit → review → accept flow tested.

## Phase 7 — Intelligence
Reality Check + next action (deterministic, numbers shown), per-project AI conversations (persisted, context-scoped, suggested questions), adaptive roadmap (analyze slippage → keep/adjust/reorganize/regenerate-phase proposals → confirm → version + change history + compare).
**Done when:** §37 steps 13–17 work; no silent plan overwrites.

## Phase 8 — Analytics & collaboration
Analytics from real data (weighted progress, completion over time, weekly activity, workload), knowledge vault (lexical search labeled), activity center filters, workspaces + roles + invites (honest no-email state), notifications (real-date generated + events, prefs), command palette, settings (profile/avatar/appearance/language/regional/notifications/password/sessions/delete), subscription entitlements enforced.
**Done when:** role-denial + entitlement tests pass.

## Phase 9 — Quality & production
Vitest unit + API integration, tsc, lint, prod build, scripted HTTP smoke executing §37 journey (Playwright only if available — state plainly), security review, docs (README + status), zip packaging.
**Done when:** §40 gate checklist verified with exact counts; [VERIFY] items listed honestly.

## Risks
- Scope breadth vs depth → working core first; every control functional or absent.
- No credentials for Supabase/Anthropic/email/payments → integration boundaries + honest states; deterministic fallbacks that are genuinely useful.
- i18n depth → dictionaries cover chrome/navigation/major headings en+fa with RTL; coverage stated honestly.

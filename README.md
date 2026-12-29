# NEXSTEP

**Turn intentions into measurable progress.**

An evidence-based execution platform: goals become phases, milestones, and tasks with dependencies — and progress is measured by accepted deliverables (proof), not checked boxes. Reality Check compares plan vs actual; the adaptive roadmap changes only with your confirmation, with full version history.

## Quick start (zero configuration)

```bash
unzip NEXSTEP.zip && cd nexstep
npm install
npm run dev        # http://localhost:3000
# production:
npm run build && npm start
```

No environment variables are required. Local mode stores data in `./.data/` (back up this folder) with private file uploads in `./.data/uploads/`. Register an account, complete onboarding, approve your first roadmap.

## What works out of the box

- **Auth** — signup/signin/signout, password reset (single-use tokens), sessions list/revoke, profile + avatar. Email verification state is modeled honestly: unverified until a mail provider is configured; local use is not blocked.
- **Onboarding (7 steps)** — objective, category, horizon, resources, analysis, editable plan review before anything is saved.
- **Goal Decomposer** — deterministic category-aware planner (clearly labeled "template-based planner") producing phases → milestones → tasks with priority, estimates (labeled), dependencies, expected output, acceptance criteria, and deliverables. Edit/add/remove/reorder/regenerate-phase/approve.
- **Dependency engine** — finish-to-start, cycle prevention with clear errors, blocked auto-detection, SVG graph, downstream impact, deadline-change proposals requiring confirmation.
- **Proof of Progress** — deliverables in 9 types and 5 states, validated private uploads with authorized download, review workflow. Verification = user confirmation or a labeled AI assessment; never an unperformed technical check.
- **Adaptive roadmap** — slippage analysis, keep/adjust/reorganize proposals applied only on confirmation, roadmap versions + change history + compare.
- **Reality Check + next actions** — deterministic insights computed from real project data, with the numbers shown.
- **Projects & tasks** — CRUD/archive/restore/duplicate/invite; list/kanban (drag-and-drop)/timeline/calendar/roadmap views; 6 task statuses, subtasks, comments, attachments, labels, estimates, actual-time logging, assignment.
- **Calendar** — month/week/day/agenda; task deadlines, milestones, events with CRUD/reschedule; timezone/week-start preferences.
- **Analytics** — transparent weighted progress (50% weighted tasks + 25% milestones + 25% accepted deliverables, components shown distinctly), completion over time, weekly activity, workload — all from real data.
- **Knowledge vault** — notes/documents/links/decisions with tags and project links; keyword (lexical) search, labeled as such.
- **Team workspaces** — owner/admin/member/viewer roles enforced server-side, shared projects, invite codes/links (honest: no email sent without a mail provider).
- **Plus** — activity center, Ctrl/Cmd+K command palette, notifications generated from real dates, settings (appearance dark/light/system, English/Persian RTL, regional, notification prefs, password, sessions, account deletion), subscription entitlements enforced (free/pro/team), explicit-load DEMO-badged demo data.

## AI (optional)

Set **one** provider in `.env.local` (see `.env.example`):

```bash
ANTHROPIC_API_KEY=...            # ANTHROPIC_MODEL=claude-sonnet-4-5 (default)
# or any OpenAI-compatible provider:
AI_API_KEY=...                   # AI_BASE_URL, AI_MODEL=gpt-4o-mini (default)
```

With a key: AI goal decomposition (structured JSON, Zod-validated, editable before approval), per-project intelligence grounded in authorized context, and labeled AI deliverable assessments. AI mutations always require your confirmation. Without a key, nothing is faked — the template planner and deterministic analysis run instead. **Live AI is [VERIFY]** until tested with your key.

## Database

- **Local mode (tested default):** persistent JSON store behind a repository seam (`src/lib/store.ts`), single-instance.
- **Supabase/Postgres (production path):** `supabase/migrations/0001_nexstep.sql` creates all 27 spec tables with UUID PKs, FKs, indexes, soft-delete, RLS policies for user/workspace data, and private storage bucket policy notes. `supabase/seed.sql` is development-only. Apply with `supabase db push`, then **verify RLS with multiple users/roles** — this path is **[VERIFY]**, untested against a live project.

## Environment variables

All optional; documented in `.env.example`: `NEXT_PUBLIC_APP_URL`, `NEXSTEP_DATA_DIR`, `ALLOW_DEV_RESET_LINK` (local dev only), `ANTHROPIC_API_KEY/MODEL`, `AI_API_KEY/BASE_URL/MODEL`, `NEXT_PUBLIC_SUPABASE_URL/ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, future `STRIPE_*` / `SMTP_URL`.

## Testing

```bash
npm test           # Vitest unit + integration (25 tests)
npm run typecheck  # TypeScript strict
npm run lint
npm run build
```

Verified at delivery: 25/25 Vitest, typecheck + lint clean, production build (19 routes), and a 59-check scripted HTTP smoke test executing the §37 journey end-to-end (landing → register → onboarding plan → approve → task update + dependency block → deliverable submit/accept → analytics → reality check → roadmap adjust + history → calendar → knowledge → workspace invite + viewer denial → palette search → settings theme/fa → demo load/remove → logout → second-user isolation). Playwright was not available in the build environment, so E2E is scripted HTTP, stated plainly. Visual rendering was not browser-checked.

## Deploy

Self-host/VPS: `npm run build && npm start` behind HTTPS with a persistent volume for `.data/`. Serverless (e.g. Vercel) requires finishing the Supabase repository path first — the local JSON store and in-process rate limiting are single-instance.

## Known limitations

- **[VERIFY]** Supabase/RLS live, Anthropic/OpenAI live AI, email verification/reset/invite delivery, payments (entitlements enforced; checkout honestly returns "billing not configured"), push notifications.
- Persian (fa) dictionaries cover navigation, chrome, and major headings with full RTL; some deep form labels remain English.
- Local store is single-instance; rate limiting is in-process.
- Knowledge search is lexical; semantic search is not implemented and not claimed.

## Docs

`PRODUCT_ARCHITECTURE.md` · `DATABASE_SCHEMA.md` · `IMPLEMENTATION_PLAN.md` · `DESIGN_SYSTEM.md` · `AI_ARCHITECTURE.md` · `DEVELOPMENT_STATUS.md`

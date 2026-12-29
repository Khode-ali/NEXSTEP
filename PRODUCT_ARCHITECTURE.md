# NEXSTEP — Product Architecture

**Tagline:** Turn intentions into measurable progress.
**Philosophy:** Evidence-Based Execution — progress is measured by meaningful outcomes (deliverables), not completed checkboxes.

## Users
Individuals (goals, learning), freelancers (client projects, proof of progress), small teams (shared workspaces, roles, assignments).

## Core loop (§37 journey)
Landing → register → onboarding (7 steps) → goal → analysis (AI or labeled deterministic planner) → roadmap review/edit → approve → project saved → workspace (phases/milestones/tasks/dependencies) → task updates → deliverable submission + review → analytics reflect real data → Reality Check recommendations → adaptive roadmap update → version + change history recorded.

## Application areas
Landing, auth, onboarding, dashboard, projects, project workspace (tasks/kanban/roadmap graph/deliverables/intelligence/analytics/activity), goal decomposer, calendar, deliverables gallery, analytics, knowledge vault, team workspaces, activity center, command palette (Ctrl/Cmd+K), notifications, settings, subscription architecture.

## Architecture decisions (documented deviations from §3)
| Spec preference | Decision | Reason |
|---|---|---|
| Supabase/Postgres/Auth/Storage/RLS | Zero-credential **local mode** is the tested default: persistent server-side JSON store (`.data/`, atomic writes + write queue) behind a repository seam (`src/lib/store.ts`), scrypt auth, hashed session tokens in httpOnly cookie, private file storage with authorized download. Full Supabase SQL migrations + RLS for all 27 tables ship in `supabase/migrations/` as the production path — **[VERIFY]** untested without a Supabase project. | Product must run and be verifiable with no credentials; never fake an integration. |
| shadcn/ui | Own shadcn-style components (`src/components/ui.tsx`) | Same patterns, fewer moving parts, full control of tokens. |
| Recharts / Framer Motion / React Hook Form | Custom SVG charts, CSS transitions (reduced-motion respected), controlled forms + Zod (client + server) | Avoid dependencies for things implemented simply and accessibly. |
| Anthropic Claude | Modular AI service supporting **Anthropic** (`ANTHROPIC_API_KEY`) and any **OpenAI-compatible** provider (`AI_API_KEY`/`AI_BASE_URL`/`AI_MODEL`), server-only | Provider-agnostic per §17; no key → labeled deterministic planner + data-grounded Reality Check, never fake AI. |
| Drag and drop library | Native HTML5 drag-and-drop (kanban) | No dependency needed. |

## Layers
- `src/lib/types.ts` — domain types & enums.
- `src/lib/store.ts` — persistence seam (local JSON; swap for Supabase repository).
- `src/lib/auth.ts` — hashing, sessions, reset tokens, rate limits.
- `src/lib/permissions.ts` — workspace roles, project access (IDOR protection).
- `src/lib/planner.ts` — deterministic category-aware goal decomposition + plan schema.
- `src/lib/deps.ts` — dependency engine (cycle prevention, blocked, downstream, critical path).
- `src/lib/progress.ts` — transparent weighted progress model.
- `src/lib/reality.ts` — Reality Check + next-action insights from real data.
- `src/lib/analytics.ts` — metrics from real records only.
- `src/lib/ai.ts` — provider abstraction, prompt templates + versions, structured-output validation.
- `src/lib/services.ts` — business operations (all authorization enforced here).
- `src/app/api/**` — thin route handlers: parse → validate (Zod) → service → JSON.
- `src/components/**`, `src/app/**` — UI; `src/locales/**` — en/fa dictionaries.

## Security posture
Server-side authorization on every operation (client checks are UX only), ownership/workspace checks before any read/write (404 on no access, no existence leak), Zod validation, XSS-safe rendering (no raw HTML injection of user content), upload type/size validation + private storage, rate limits on auth/AI/upload, security headers, audit log, prompt-injection defense (user content delimited as data), AI mutations require explicit user confirmation, no secrets in client code or logs.

## Honesty rules
No fake buttons/charts/testimonials/stats. Demo data is explicit-load, DEMO-badged, removable, never mixed silently. Estimates labeled estimates. Deliverable "verification" only claims what actually happened (user confirmation or labeled AI assessment). Email/push/payments/Supabase/live-AI are integration boundaries with honest not-configured states until credentials exist.

# NEXSTEP — AI Architecture

## Principles
Server-only keys. Structured JSON outputs validated with Zod before any use. Never trust raw AI output; never execute AI-generated code/SQL. AI mutations require explicit user confirmation. User/retrieved content is untrusted data — delimited in prompts, cannot override system instructions. No fake AI: without a key, the labeled deterministic planner + data-grounded Reality Check run instead.

## Providers (`src/lib/ai.ts`)
- **Anthropic:** `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (default `claude-sonnet-4-5`), Messages API.
- **OpenAI-compatible:** `AI_API_KEY`, `AI_BASE_URL` (default `https://api.openai.com/v1`), `AI_MODEL` (default `gpt-4o-mini`), Chat Completions with JSON mode where supported.
- Selection: Anthropic if its key set, else OpenAI-compatible if set, else unavailable state. Status endpoint exposes only booleans/provider/model — never keys.

## Prompt templates + versioning
Templates in code with `id` + `version` (e.g. `goal-decompose@v1`, `project-intelligence@v1`, `deliverable-review@v1`, `roadmap-adapt@v1`). Every AI message/usage record stores template id+version, provider, model.

## Flows
1. **Goal decomposition:** input goal/category/horizon/resources → structured plan JSON (goal summary, outcome, assumptions, missing info, challenges, phases→milestones→tasks with priority/estimate/dependencies/expected output/acceptance criteria/deliverables) → Zod schema validation (dedupe, dependency refs exist, acyclic) → editable review → user approves → persisted. Regenerate-section re-runs one phase.
2. **Project intelligence:** context = authorized project slice only (details, tasks, milestones, deps, deliverables, activity, constraints; size-capped) → answer + suggested actions. Suggested questions provided. Conversations persisted per project.
3. **Deliverable review:** deliverable content/metadata → labeled **AI assessment** (strengths, gaps vs acceptance criteria, recommendation) stored as review with `aiAssessment: true`; never presented as technical verification; human decision still required.
4. **Adaptive roadmap:** slippage analysis (deterministic numbers) + optional AI proposal; apply only on confirmation; version + change history written.

## Reliability & accounting
Timeout, bounded retry (429/5xx, exponential backoff, max 2), per-user rate limit, plan-based AI usage limits (entitlements), usage records with tokens/cost **only when the provider returns them**, request logging without sensitive content (ids, template, status, latency). Errors surface as honest messages; deterministic fallback offered where applicable.

## Deterministic engine (no key)
`src/lib/planner.ts`: category-aware templates (education, career, business, software, personal, research, creative, other) parameterized by the user's goal/horizon/resources → phases/milestones/tasks with dependencies, estimates labeled estimates, missing-info questions, assumptions/challenges derived from inputs. UI label: "Template-based planner — connect AI for generated plans." Reality Check/next-action: pure computation over real project data with the numbers shown.

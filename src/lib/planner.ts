import { z } from "zod";
import { Category } from "./types";

/** Plan structure shared by the deterministic planner and AI generation.
 *  Every AI output is validated against planSchema before use. */
export const planTaskSchema = z.object({
  key: z.string().min(1).max(40),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).default(""),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  estimateHours: z.number().min(0.25).max(500).default(4),
  dependsOnKeys: z.array(z.string()).default([]),
  expectedOutput: z.string().max(500).default(""),
  acceptanceCriteria: z.string().max(1000).default(""),
  deliverable: z.object({
    title: z.string().min(2).max(200),
    type: z.enum(["file", "image", "document", "url", "github", "website", "text", "video", "other"]).default("document"),
  }).optional(),
});
export const planSchema = z.object({
  summary: z.string().max(2000),
  outcome: z.string().max(1000),
  assumptions: z.array(z.string().max(500)).max(10).default([]),
  missingInfo: z.array(z.string().max(500)).max(10).default([]),
  challenges: z.array(z.string().max(500)).max(10).default([]),
  phases: z.array(z.object({
    title: z.string().min(2).max(200),
    description: z.string().max(1000).default(""),
    milestones: z.array(z.object({
      title: z.string().min(2).max(200),
      description: z.string().max(1000).default(""),
      tasks: z.array(planTaskSchema).min(1).max(12),
    })).min(1).max(6),
  })).min(1).max(8),
});
export type Plan = z.infer<typeof planSchema>;
export type PlanTask = z.infer<typeof planTaskSchema>;

export function validatePlan(raw: unknown): Plan {
  const plan = planSchema.parse(raw);
  const keys = new Set<string>();
  const titles = new Set<string>();
  for (const ph of plan.phases) for (const ms of ph.milestones) for (const t of ms.tasks) {
    if (keys.has(t.key)) throw new Error(`Duplicate task key in plan: ${t.key}`);
    keys.add(t.key);
    const norm = t.title.trim().toLowerCase();
    if (titles.has(norm)) throw new Error(`Duplicate task in plan: ${t.title}`);
    titles.add(norm);
  }
  for (const ph of plan.phases) for (const ms of ph.milestones) for (const t of ms.tasks) {
    t.dependsOnKeys = t.dependsOnKeys.filter((k) => keys.has(k) && k !== t.key);
  }
  // Cycle check (DFS)
  const adj = new Map<string, string[]>();
  for (const ph of plan.phases) for (const ms of ph.milestones) for (const t of ms.tasks) adj.set(t.key, t.dependsOnKeys);
  const state = new Map<string, number>();
  const visit = (k: string): boolean => {
    if (state.get(k) === 1) return true;
    if (state.get(k) === 2) return false;
    state.set(k, 1);
    for (const d of adj.get(k) || []) if (visit(d)) return true;
    state.set(k, 2);
    return false;
  };
  for (const k of keys) if (visit(k)) throw new Error("Plan contains a circular dependency");
  return plan;
}

interface Tmpl { phase: string; milestone: string; tasks: [string, string, number, string][] }
const TEMPLATES: Record<Category, Tmpl[]> = {
  software: [
    { phase: "Define", milestone: "Scope and requirements documented", tasks: [
      ["Write the product brief", "Problem, target user, core features, out-of-scope list.", 3, "Product brief document"],
      ["Choose the tech stack", "Compare options against constraints; record the decision and why.", 2, "Decision record"],
      ["Set up repository and tooling", "Repo, README, lint/typecheck/test commands running.", 2, "Repository URL"],
    ]},
    { phase: "Build core", milestone: "Core feature works end-to-end", tasks: [
      ["Design the data model", "Entities, relations, and the main user flows.", 4, "Schema document"],
      ["Implement the core feature", "Smallest end-to-end slice a user can actually use.", 16, "Working build / demo URL"],
      ["Add authentication and authorization", "Accounts, sessions, per-user data isolation.", 8, "Tested auth flow"],
    ]},
    { phase: "Harden", milestone: "Tested and documented", tasks: [
      ["Write automated tests", "Cover core logic and the main user journey.", 8, "Test report"],
      ["Polish UI and empty/error states", "Every screen handles loading, empty, and failure.", 6, "Screenshots"],
      ["Write setup and usage documentation", "Install, configure, run, deploy.", 3, "README"],
    ]},
    { phase: "Launch", milestone: "Published and announced", tasks: [
      ["Deploy to production", "HTTPS, backups, environment documented.", 4, "Live URL"],
      ["Collect first feedback", "Share with 3–5 real users; log issues.", 4, "Feedback notes"],
    ]},
  ],
  education: [
    { phase: "Assess", milestone: "Starting point measured", tasks: [
      ["Take a diagnostic test", "Measure current level honestly before planning study.", 2, "Diagnostic results"],
      ["Map the syllabus", "List every topic and weight by importance.", 2, "Syllabus map"],
    ]},
    { phase: "Learn", milestone: "Core material covered", tasks: [
      ["Study block 1: foundations", "Active recall + practice problems, not re-reading.", 12, "Notes + solved problems"],
      ["Study block 2: advanced topics", "Timed practice under exam-like conditions.", 12, "Practice scores"],
      ["Build a proof project", "Apply the material in one tangible artifact.", 8, "Project / portfolio piece"],
    ]},
    { phase: "Validate", milestone: "Readiness proven", tasks: [
      ["Full mock exam / assessment", "Real conditions, honest scoring.", 4, "Mock results"],
      ["Review weak areas", "Targeted drills on the lowest-scoring topics.", 6, "Weak-area log"],
    ]},
  ],
  business: [
    { phase: "Validate", milestone: "Problem validated with real people", tasks: [
      ["Interview 5 potential customers", "Ask about the problem, not your solution.", 6, "Interview notes"],
      ["Define the offer", "Who, what outcome, what price, why you.", 3, "Offer one-pager"],
    ]},
    { phase: "Build", milestone: "Minimum sellable version ready", tasks: [
      ["Create the landing page", "Clear promise, proof, one call to action.", 6, "Live landing page"],
      ["Deliver the first version manually", "Serve first customers by hand before automating.", 16, "First delivery evidence"],
    ]},
    { phase: "Grow", milestone: "Repeatable acquisition", tasks: [
      ["Set up one acquisition channel", "Pick one channel and run it for 4 weeks.", 8, "Channel metrics"],
      ["Collect testimonials and proof", "Real words from real customers only.", 3, "Testimonial page"],
    ]},
  ],
  career: [
    { phase: "Position", milestone: "Target role defined", tasks: [
      ["Research 10 target roles", "Collect required skills from real postings.", 3, "Skills gap list"],
      ["Audit current evidence", "Projects, results, references you can prove.", 2, "Evidence inventory"],
    ]},
    { phase: "Build proof", milestone: "Portfolio demonstrates the skills", tasks: [
      ["Complete one flagship project", "Chosen to close the biggest skills gap.", 20, "Project + case study"],
      ["Rewrite resume around evidence", "Outcomes and artifacts, not adjectives.", 4, "Resume PDF"],
    ]},
    { phase: "Apply", milestone: "Applications submitted", tasks: [
      ["Apply to first 10 roles", "Tailor each application to the posting.", 8, "Application tracker"],
      ["Prepare interview stories", "STAR stories backed by your evidence.", 4, "Story bank"],
    ]},
  ],
  research: [
    { phase: "Frame", milestone: "Question and method defined", tasks: [
      ["Write the research question", "Specific, answerable, worth answering.", 2, "Research brief"],
      ["Literature scan", "What is already known; where is the gap.", 8, "Annotated bibliography"],
    ]},
    { phase: "Investigate", milestone: "Evidence collected", tasks: [
      ["Collect data / run experiments", "Follow the method; log everything.", 20, "Dataset / lab notes"],
      ["Analyze results", "Honest analysis, including null results.", 10, "Analysis report"],
    ]},
    { phase: "Publish", milestone: "Findings shared", tasks: [
      ["Write up findings", "Clear structure, reproducible detail.", 10, "Manuscript / report"],
      ["Share for peer feedback", "Send to 2+ knowledgeable readers.", 3, "Feedback log"],
    ]},
  ],
  creative: [
    { phase: "Concept", milestone: "Concept locked", tasks: [
      ["Define the concept and audience", "One sentence: what, for whom, why it matters.", 2, "Concept note"],
      ["Create references / moodboard", "Collect examples of the quality bar.", 3, "Reference board"],
    ]},
    { phase: "Produce", milestone: "First complete draft", tasks: [
      ["Produce the first full draft", "Finish ugly rather than polish fragments.", 16, "Draft artifact"],
      ["Get structured critique", "Specific questions to specific people.", 3, "Critique notes"],
    ]},
    { phase: "Refine & release", milestone: "Published", tasks: [
      ["Revise based on critique", "Address the strongest objections first.", 10, "Final artifact"],
      ["Publish and announce", "Put it where the audience actually is.", 3, "Published URL"],
    ]},
  ],
  personal: [
    { phase: "Clarify", milestone: "Outcome defined measurably", tasks: [
      ["Define the measurable outcome", "How will you know it worked? Write the number/date.", 1, "Outcome statement"],
      ["Remove the biggest obstacle", "Environment design beats willpower.", 2, "Before/after note"],
    ]},
    { phase: "Execute", milestone: "Habit/system running", tasks: [
      ["Weekly execution block 1", "Scheduled sessions, tracked honestly.", 6, "Tracking log"],
      ["Weekly execution block 2", "Adjust based on what the log shows.", 6, "Tracking log"],
    ]},
    { phase: "Review", milestone: "Result evaluated", tasks: [
      ["Measure against the outcome", "Compare result to the defined outcome.", 1, "Review note"],
    ]},
  ],
  other: [
    { phase: "Define", milestone: "Goal scoped", tasks: [
      ["Write the outcome statement", "Measurable end state and deadline.", 2, "Outcome statement"],
      ["List constraints and resources", "Time, budget, tools, people.", 1, "Constraints list"],
    ]},
    { phase: "Execute", milestone: "Main work complete", tasks: [
      ["Complete the core work block", "The largest chunk of actual progress.", 16, "Work artifact"],
      ["Review and fix gaps", "Check against acceptance criteria.", 6, "Review notes"],
    ]},
    { phase: "Finish", milestone: "Delivered and reviewed", tasks: [
      ["Deliver the final result", "Share/submit/publish as appropriate.", 3, "Final deliverable"],
      ["Retrospective", "What worked, what to change next time.", 1, "Retro note"],
    ]},
  ],
};

export interface PlannerInput {
  goal: string; category: Category; horizon: string; targetDate?: string;
  resources?: string; hoursPerWeek?: number;
}
/** Deterministic, category-aware planner. Labeled in UI as template-based —
 *  never presented as AI. Estimates are estimates. */
export function deterministicPlan(input: PlannerInput): Plan {
  const tmpl = TEMPLATES[input.category] || TEMPLATES.other;
  const goalShort = input.goal.trim().replace(/\s+/g, " ").slice(0, 140);
  let prevKey: string | null = null;
  let n = 0;
  const phases = tmpl.map((p) => ({
    title: p.phase,
    description: `${p.phase} phase for: ${goalShort}`,
    milestones: [{
      title: p.milestone,
      description: "",
      tasks: p.tasks.map(([title, description, hours, output]) => {
        n += 1;
        const key = `t${n}`;
        const task: PlanTask = {
          key, title, description,
          priority: n <= 2 ? "high" : "medium",
          estimateHours: hours,
          dependsOnKeys: prevKey ? [prevKey] : [],
          expectedOutput: output,
          acceptanceCriteria: `${output} exists and can be shown to someone else.`,
          deliverable: { title: output, type: /url|website|page/i.test(output) ? "url" : /repo/i.test(output) ? "github" : "document" },
        };
        prevKey = key;
        return task;
      }),
    }],
  }));
  const totalHours = phases.flatMap((p) => p.milestones.flatMap((m) => m.tasks)).reduce((s, t) => s + t.estimateHours, 0);
  const missing: string[] = [];
  if (!input.targetDate && input.horizon === "none") missing.push("No deadline set — when do you want this done by?");
  if (!input.resources?.trim()) missing.push("What resources (time per week, tools, budget, existing skills) can you commit?");
  if (input.goal.trim().split(/\s+/).length < 6) missing.push("The goal is very brief — what does success look like in concrete terms?");
  const assumptions = [
    `Template-based plan for the "${input.category}" category, parameterized by your goal text.`,
    `Total estimated effort ≈ ${totalHours} hours (estimate, not a guarantee).`,
    input.hoursPerWeek ? `At ${input.hoursPerWeek} h/week that is roughly ${Math.max(1, Math.ceil(totalHours / input.hoursPerWeek))} weeks.` : "Weekly availability not specified; deadlines are spread across the horizon.",
  ];
  return validatePlan({
    summary: `Plan to achieve: ${goalShort}`,
    outcome: `A completed, demonstrable result for "${goalShort}" with deliverable evidence at each milestone.`,
    assumptions, missingInfo: missing,
    challenges: [
      "Scope creep: keep the first version small enough to finish.",
      "Motivation dips: deliverables per milestone make progress visible.",
      "Unrealistic scheduling: estimates are labeled and adjustable in review.",
    ],
    phases,
  });
}

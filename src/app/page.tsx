"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, GitBranch, PackageCheck, Radar, Sparkles, Target, Users } from "lucide-react";
import { Badge, Card, ProgressBar, btnGhost, btnPrimary } from "@/components/ui";
import { applyPrefs } from "@/components/shell";

const faqs = [
  ["Is the AI real?", "When an Anthropic or OpenAI-compatible key is configured, NEXSTEP generates structured plans and project intelligence server-side, validated before use. Without a key, a clearly labeled template-based planner and data-grounded Reality Check run instead — never fake AI."],
  ["What is Proof of Progress?", "Every important milestone carries a deliverable: a file, URL, repository, document, or text submission. Progress counts accepted evidence, not just checked boxes. Verification claims only what actually happened — your confirmation or a labeled AI assessment."],
  ["Can teams use it?", "Yes — workspaces with owner/admin/member/viewer roles enforced server-side, shared projects, assignments, and comments. Invites use shareable codes; no email is claimed sent until a mail provider is configured."],
  ["Does it support Persian?", "Yes — English and Persian (RTL, Vazirmatn) for navigation and major interface areas, switchable in Settings. Some deep form labels remain English; coverage is stated honestly in the docs."],
  ["Where does my data live?", "Local mode stores data on your server in .data/ with private file storage. Supabase/Postgres migrations with row-level security are included for production deployment."],
];
export default function Landing() {
  const [openFaq, setOpenFaq] = useState(0);
  useEffect(() => { applyPrefs(); }, []);
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent font-bold text-white">N</span>
        <span className="font-semibold tracking-wide">NEXSTEP</span>
        <nav className="ms-auto flex items-center gap-2" aria-label="Landing">
          <a href="#how" className="hidden px-3 py-2 text-sm text-muted hover:text-text sm:block">How it works</a>
          <a href="#capabilities" className="hidden px-3 py-2 text-sm text-muted hover:text-text sm:block">Capabilities</a>
          <a href="#faq" className="hidden px-3 py-2 text-sm text-muted hover:text-text sm:block">FAQ</a>
          <Link href="/login" className={btnGhost}>Sign in</Link>
          <Link href="/register" className={btnPrimary}>Start Building</Link>
        </nav>
      </header>

      <section className="relative mx-auto max-w-6xl px-4 pb-16 pt-14 text-center">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-accent/10 blur-3xl" />
        <Badge tone="accent">Evidence-Based Execution</Badge>
        <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold leading-tight sm:text-5xl">
          Turn intentions into measurable progress.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-muted sm:text-lg">
          An intelligent execution system that transforms ambitious goals into structured projects,
          meaningful deliverables, and measurable outcomes. Stop planning endlessly. Start making things happen.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/register" className={`${btnPrimary} px-6 py-3 text-base`}>Start Building <ArrowRight size={18} /></Link>
          <a href="#how" className={`${btnGhost} px-6 py-3 text-base`}>Explore NEXSTEP</a>
        </div>

        <div className="mx-auto mt-12 max-w-4xl text-start">
          <Card className="shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">Project workspace</p>
              <Badge tone="warning">Demo preview — sample data</Badge>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-3">
                <ProgressBar value={62} label="Overall progress (weighted)" />
                <ProgressBar value={71} label="Task completion" />
                <ProgressBar value={50} label="Milestones" />
                <ProgressBar value={67} label="Accepted deliverables" />
              </div>
              <div className="space-y-2 text-sm">
                <p className="font-medium">Next actions</p>
                <p className="flex gap-2 text-muted"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-success" /> Build homepage — high priority, unblocks 3 tasks</p>
                <p className="flex gap-2 text-muted"><GitBranch size={16} className="mt-0.5 shrink-0 text-accent" /> Add projects section — blocked by homepage</p>
                <p className="flex gap-2 text-muted"><PackageCheck size={16} className="mt-0.5 shrink-0 text-accent2" /> Submit staging URL as proof</p>
              </div>
              <div className="rounded-xl2 bg-surface2 p-3 text-sm">
                <p className="flex items-center gap-2 font-medium"><Radar size={16} className="text-warning" /> Reality Check</p>
                <p className="mt-1 text-muted">Next milestone is due in 6 days. 2/4 tasks complete; 0/2 deliverables accepted. Submit proof before adding new scope.</p>
              </div>
            </div>
          </Card>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-3xl font-bold">How NEXSTEP works</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-4">
          {[
            [Target, "1. State the goal", "Describe what you want to achieve, your horizon, and your resources."],
            [Sparkles, "2. Decompose it", "AI (or the labeled template planner) builds phases, milestones, tasks, dependencies, and deliverables — editable before you approve."],
            [PackageCheck, "3. Prove progress", "Submit real deliverables for each milestone. Accepted evidence drives your progress score."],
            [Radar, "4. Adapt honestly", "Reality Check compares plan vs actual; the roadmap adjusts only with your confirmation, with version history."],
          ].map(([Icon, title, body]) => (
            <Card key={title as string}>
              <Icon size={22} className="text-accent" />
              <h3 className="mt-3 font-semibold">{title as string}</h3>
              <p className="mt-1 text-sm text-muted">{body as string}</p>
            </Card>
          ))}
        </div>
      </section>

      <section id="capabilities" className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-3xl font-bold">Key capabilities</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Goal Decomposer", "Vague goals become executable structures with acceptance criteria per task."],
            ["Dependency engine", "Finish-to-start dependencies, cycle prevention, blocked detection, visual graph, downstream impact."],
            ["Proof of Progress", "Nine deliverable types, review workflow, gallery, and honest verification states."],
            ["Adaptive roadmap", "Slippage analysis with keep / adjust / reorganize proposals — never silent overwrites."],
            ["Project intelligence", "Context-aware answers grounded in your actual project data, with suggested next actions."],
            ["Team workspaces", "Roles enforced server-side, shared projects, assignments, comments, activity history."],
            ["Calendar & kanban", "Month/week/day/agenda calendar, drag-and-drop kanban, timeline and roadmap views."],
            ["Analytics that mean something", "Transparent weighted progress; task, milestone, and deliverable completion shown distinctly."],
            ["Knowledge vault", "Notes, decisions, and references linked to projects, searchable by keyword."],
          ].map(([title, body]) => (
            <Card key={title}><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-muted">{body}</p></Card>
          ))}
        </div>
        <Card className="mt-6">
          <h3 className="flex items-center gap-2 font-semibold"><Users size={18} className="text-accent" /> Who it is for</h3>
          <p className="mt-1 text-sm text-muted">
            Individuals pursuing serious goals, freelancers who must show clients real proof of progress,
            and small teams who need shared execution without enterprise bloat.
          </p>
        </Card>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-center text-3xl font-bold">Not another task manager</h2>
        <div className="mx-auto mt-8 max-w-3xl overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead><tr className="border-b border-border text-muted">
              <th className="py-2 pe-4 text-start font-medium">Capability</th>
              <th className="py-2 pe-4 text-start font-medium">Typical task app</th>
              <th className="py-2 text-start font-medium">NEXSTEP</th>
            </tr></thead>
            <tbody>
              {[
                ["Progress measure", "Checked boxes", "Accepted deliverables + weighted model"],
                ["Planning", "Manual lists", "Goal decomposition with dependencies"],
                ["When plans slip", "Silent overdue pile", "Reality Check + confirmed roadmap adaptation"],
                ["Evidence", "Attachments, maybe", "Deliverable review workflow per milestone"],
              ].map(([a, b, c]) => (
                <tr key={a} className="border-b border-border/60">
                  <td className="py-2.5 pe-4 font-medium">{a}</td><td className="py-2.5 pe-4 text-muted">{b}</td><td className="py-2.5">{c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-3xl px-4 py-14">
        <h2 className="text-center text-3xl font-bold">FAQ</h2>
        <div className="mt-8 space-y-2">
          {faqs.map(([q, a], i) => (
            <Card key={q} className="!p-0">
              <button className="flex w-full items-center justify-between px-4 py-3 text-start font-medium"
                aria-expanded={openFaq === i} onClick={() => setOpenFaq(openFaq === i ? -1 : i)}>
                {q}<span className="text-muted">{openFaq === i ? "−" : "+"}</span>
              </button>
              {openFaq === i && <p className="px-4 pb-4 text-sm text-muted">{a}</p>}
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 text-center">
        <h2 className="text-3xl font-bold">Your next step is measurable.</h2>
        <p className="mx-auto mt-2 max-w-xl text-muted">Create an account, state one goal, and approve your first evidence-based roadmap in minutes.</p>
        <Link href="/register" className={`${btnPrimary} mt-6 px-6 py-3 text-base`}>Start Building <ArrowRight size={18} /></Link>
      </section>
      <footer className="border-t border-border py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 text-sm text-muted">
          <span className="font-semibold text-text">NEXSTEP</span>
          <span>Turn intentions into measurable progress.</span>
          <span className="ms-auto flex gap-4">
            <Link href="/login" className="hover:text-text">Sign in</Link>
            <Link href="/register" className="hover:text-text">Create account</Link>
            <a href="#faq" className="hover:text-text">FAQ</a>
          </span>
        </div>
      </footer>
    </div>
  );
}

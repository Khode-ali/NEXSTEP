"use client";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity, BarChart3, Bell, BookOpen, CalendarDays, CheckCheck, FolderKanban, LayoutDashboard,
  LogOut, PackageCheck, Plus, Search, Settings, Sparkles, Users,
} from "lucide-react";
import { api } from "@/lib/client";
import { dict, DictKey } from "@/locales/dictionaries";
import { Badge, btnGhost, btnPrimary, inputCls } from "./ui";

export interface Me {
  id: string; name: string; email: string; emailVerified: boolean; plan: string; onboarded: boolean;
  prefs: { theme: string; language: "en" | "fa"; timezone: string; dateFormat: string; timeFormat: string; weekStart: number;
    notifyDeadlines: boolean; notifyAssignments: boolean; notifyReviews: boolean; notifyInvites: boolean; emailNotifications: boolean };
}
interface Ctx {
  me: Me | null; lang: "en" | "fa"; t: (k: DictKey) => string;
  toast: (msg: string, kind?: "success" | "error") => void;
  refreshMe: () => Promise<void>;
}
const AppCtx = createContext<Ctx>({ me: null, lang: "en", t: (k) => dict.en[k], toast: () => {}, refreshMe: async () => {} });
export const useApp = () => useContext(AppCtx);

export function applyPrefs(prefs?: Me["prefs"]) {
  const theme = prefs?.theme || localStorage.getItem("nexstep-theme") || "dark";
  const resolved = theme === "system"
    ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : theme;
  document.documentElement.dataset.theme = resolved;
  const lang = prefs?.language || (localStorage.getItem("nexstep-lang") as "en" | "fa") || "en";
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
  localStorage.setItem("nexstep-theme", theme);
  localStorage.setItem("nexstep-lang", lang);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: string }[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<{ items: Record<string, unknown>[]; unread: number }>({ items: [], unread: 0 });

  const toast = useCallback((msg: string, kind: "success" | "error" = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const refreshMe = useCallback(async () => {
    try {
      const r = await api<{ user: Me }>("/api/auth/me");
      setMe(r.user);
      applyPrefs(r.user.prefs);
    } catch { router.replace("/login"); }
  }, [router]);
  const loadNotifs = useCallback(async () => {
    try { setNotifs(await api("/api/notifications")); } catch { /* bell stays quiet */ }
  }, []);
  useEffect(() => { applyPrefs(); refreshMe(); loadNotifs(); }, [refreshMe, loadNotifs]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen((o) => !o); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const lang = me?.prefs.language || "en";
  const t = useCallback((k: DictKey) => dict[lang][k] || dict.en[k], [lang]);
  const nav = [
    { href: "/app", label: t("dashboard"), icon: LayoutDashboard },
    { href: "/app/projects", label: t("projects"), icon: FolderKanban },
    { href: "/app/decomposer", label: t("decomposer"), icon: Sparkles },
    { href: "/app/calendar", label: t("calendar"), icon: CalendarDays },
    { href: "/app/deliverables", label: t("deliverables"), icon: PackageCheck },
    { href: "/app/analytics", label: t("analytics"), icon: BarChart3 },
    { href: "/app/knowledge", label: t("knowledge"), icon: BookOpen },
    { href: "/app/workspaces", label: t("workspaces"), icon: Users },
    { href: "/app/activity", label: t("activity"), icon: Activity },
    { href: "/app/settings", label: t("settings"), icon: Settings },
  ];
  const isActive = (href: string) => href === "/app" ? pathname === "/app" : pathname.startsWith(href);

  return (
    <AppCtx.Provider value={{ me, lang, t, toast, refreshMe }}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-[60] focus:bg-accent focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-e border-border bg-bg2 p-4 md:flex" aria-label="Main navigation">
          <Link href="/app" className="flex items-center gap-2 px-2 py-1">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent font-bold text-white">N</span>
            <span className="font-semibold tracking-wide">NEXSTEP</span>
          </Link>
          <button className={`${btnGhost} mt-4 w-full justify-start text-muted`} onClick={() => setPaletteOpen(true)}>
            <Search size={16} /> {t("search")} <kbd className="ms-auto rounded border border-border px-1 text-[10px]">Ctrl K</kbd>
          </button>
          <Link href="/app/projects?new=1" className={`${btnPrimary} mt-2 w-full`}><Plus size={16} /> {t("newProject")}</Link>
          <nav className="mt-5 flex-1 space-y-1 overflow-y-auto">
            {nav.map((n) => (
              <Link key={n.href} href={n.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${isActive(n.href) ? "bg-accent/15 font-medium text-accent" : "text-muted hover:bg-surface2 hover:text-text"}`}>
                <n.icon size={17} /> {n.label}
              </Link>
            ))}
          </nav>
          <div className="border-t border-border pt-3">
            <p className="truncate px-2 text-sm font-medium">{me?.name || "…"}</p>
            <p className="truncate px-2 text-xs text-muted">{me?.email}</p>
            <div className="mt-1 flex items-center gap-2 px-2">
              <Badge tone="accent">{me?.plan || "free"}</Badge>
              {me && !me.emailVerified && <Badge tone="warning">email unverified</Badge>}
            </div>
            <button className={`${btnGhost} mt-2 w-full justify-start`} onClick={async () => {
              await api("/api/auth/signout", { method: "POST" }).catch(() => {});
              router.replace("/login");
            }}><LogOut size={16} /> {t("signOut")}</button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-border bg-bg/90 px-4 py-2.5 backdrop-blur">
            <Link href="/app" className="flex items-center gap-2 md:hidden">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent font-bold text-white">N</span>
              <span className="font-semibold">NEXSTEP</span>
            </Link>
            <button className={`${btnGhost} ms-auto md:ms-0`} onClick={() => setPaletteOpen(true)} aria-label={t("commandPalette")}>
              <Search size={16} /> <span className="hidden sm:inline">{t("search")}</span>
            </button>
            <div className="relative ms-auto md:ms-0">
              <button className={`${btnGhost} relative`} aria-label={t("notifications")}
                onClick={() => { setNotifOpen((o) => !o); loadNotifs(); }}>
                <Bell size={17} />
                {notifs.unread > 0 && <span className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold text-white">{notifs.unread}</span>}
              </button>
              {notifOpen && (
                <div className="absolute end-0 top-12 z-50 w-80 max-w-[90vw] rounded-xl2 border border-border bg-surface p-3 shadow-xl" role="dialog" aria-label={t("notifications")}>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-semibold">{t("notifications")}</p>
                    <button className="flex items-center gap-1 text-xs text-accent" onClick={async () => {
                      setNotifs(await api("/api/notifications", { body: { action: "read-all" } }));
                    }}><CheckCheck size={14} /> {t("markAllRead")}</button>
                  </div>
                  <div className="max-h-80 space-y-1 overflow-y-auto">
                    {notifs.items.length === 0 && <p className="py-4 text-center text-sm text-muted">{t("noNotifications")}</p>}
                    {notifs.items.map((n) => (
                      <button key={String(n.id)} className={`block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-surface2 ${n.read ? "opacity-60" : ""}`}
                        onClick={async () => {
                          setNotifs(await api("/api/notifications", { body: { action: "read", id: n.id } }));
                          setNotifOpen(false);
                          if (n.link) router.push(String(n.link));
                        }}>
                        <span className="font-medium">{String(n.title)}</span>
                        <span className="block text-xs text-muted">{String(n.body)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </header>
          <main id="main" className="mx-auto w-full max-w-[1280px] p-4 pb-24 md:p-6 md:pb-10">{children}</main>
        </div>

        <nav className="fixed bottom-0 left-0 right-0 z-40 flex justify-around border-t border-border bg-bg2 py-1.5 md:hidden" aria-label="Mobile navigation">
          {nav.slice(0, 5).map((n) => (
            <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] ${isActive(n.href) ? "text-accent" : "text-muted"}`}>
              <n.icon size={19} /> {n.label}
            </Link>
          ))}
          <Link href="/app/settings" className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] ${isActive("/app/settings") ? "text-accent" : "text-muted"}`}>
            <Settings size={19} /> {t("settings")}
          </Link>
        </nav>

        {paletteOpen && <Palette onClose={() => setPaletteOpen(false)} t={t} />}
        <div className="pointer-events-none fixed bottom-20 end-4 z-[70] space-y-2 md:bottom-6" aria-live="polite">
          {toasts.map((x) => (
            <div key={x.id} className={`rounded-lg border px-4 py-2.5 text-sm shadow-lg ${x.kind === "error" ? "border-error/50 bg-error/15" : "border-success/50 bg-surface"}`}>{x.msg}</div>
          ))}
        </div>
      </div>
    </AppCtx.Provider>
  );
}

function Palette({ onClose, t }: { onClose: () => void; t: (k: DictKey) => string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Record<string, { id: string; title: string; projectId?: string }[]>>({});
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    if (!q.trim()) { setResults({}); return; }
    const h = setTimeout(() => { api(`/api/search?q=${encodeURIComponent(q)}`).then((r) => setResults(r as never)).catch(() => {}); }, 180);
    return () => clearTimeout(h);
  }, [q]);
  const actions = [
    { label: t("newProject"), href: "/app/projects?new=1" },
    { label: t("decomposer"), href: "/app/decomposer" },
    { label: t("calendar"), href: "/app/calendar" },
    { label: t("analytics"), href: "/app/analytics" },
    { label: t("settings"), href: "/app/settings" },
    { label: t("knowledge"), href: "/app/knowledge" },
  ].filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));
  const items: { label: string; sub: string; href: string }[] = [
    ...actions.map((a) => ({ label: a.label, sub: "Action", href: a.href })),
    ...(results.projects || []).map((p) => ({ label: p.title, sub: "Project", href: `/app/projects/${p.id}` })),
    ...(results.tasks || []).map((x) => ({ label: x.title, sub: "Task", href: `/app/projects/${x.projectId}` })),
    ...(results.milestones || []).map((x) => ({ label: x.title, sub: "Milestone", href: `/app/projects/${x.projectId}` })),
    ...(results.deliverables || []).map((x) => ({ label: x.title, sub: "Deliverable", href: `/app/projects/${x.projectId}` })),
    ...(results.knowledge || []).map((x) => ({ label: x.title, sub: "Knowledge", href: "/app/knowledge" })),
  ];
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 p-4 pt-[10vh]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t("commandPalette")}
        className="w-full max-w-lg rounded-2xl border border-border bg-surface p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <input ref={inputRef} className={inputCls} placeholder={t("search")} value={q}
          onChange={(e) => { setQ(e.target.value); setIndex(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(items.length - 1, i + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(0, i - 1)); }
            if (e.key === "Enter" && items[index]) { onClose(); router.push(items[index].href); }
            if (e.key === "Escape") onClose();
          }} />
        <div className="mt-2 max-h-80 overflow-y-auto" role="listbox">
          {items.length === 0 && <p className="py-6 text-center text-sm text-muted">No results{q ? ` for “${q}”` : ""}</p>}
          {items.map((item, i) => (
            <button key={`${item.href}-${item.label}-${i}`} role="option" aria-selected={i === index}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-start text-sm ${i === index ? "bg-accent/15" : "hover:bg-surface2"}`}
              onMouseEnter={() => setIndex(i)}
              onClick={() => { onClose(); router.push(item.href); }}>
              <span className="truncate">{item.label}</span>
              <span className="ms-3 shrink-0 text-xs text-muted">{item.sub}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 px-1 text-[11px] text-muted">↑↓ navigate · Enter open · Esc close</p>
      </div>
    </div>
  );
}

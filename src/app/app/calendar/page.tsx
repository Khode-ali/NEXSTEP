"use client";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { Badge, Card, Empty, ErrorBox, Field, Modal, Skeleton, btnGhost, btnPrimary, inputCls, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";

interface CalData {
  events: Record<string, unknown>[];
  taskDeadlines: Record<string, unknown>[];
  milestones: Record<string, unknown>[];
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
export default function CalendarPage() {
  const { t, toast, me } = useApp();
  const [view, setView] = useState<"month" | "week" | "day" | "agenda">("month");
  const [cursor, setCursor] = useState(new Date());
  const [eventOpen, setEventOpen] = useState(false);
  const [editEvent, setEditEvent] = useState<Record<string, unknown> | null>(null);
  const range = useMemo(() => {
    const start = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
    const end = new Date(cursor.getFullYear(), cursor.getMonth() + 2, 0);
    return { from: iso(start), to: iso(end) };
  }, [cursor]);
  const { data, error, loading, reload } = useAsync(
    () => api<CalData>(`/api/calendar?from=${range.from}&to=${range.to}`), [range.from, range.to]);

  const itemsOn = (dateStr: string) => {
    if (!data) return [];
    return [
      ...data.events.filter((e) => String(e.startsAt).slice(0, 10) === dateStr)
        .map((e) => ({ kind: "event", id: String(e.id), title: String(e.title), raw: e })),
      ...data.taskDeadlines.filter((x) => String(x.date).slice(0, 10) === dateStr)
        .map((x) => ({ kind: "task", id: String(x.id), title: `⏰ ${String(x.title)}`, href: `/app/projects/${x.projectId}` })),
      ...data.milestones.filter((x) => String(x.date).slice(0, 10) === dateStr)
        .map((x) => ({ kind: "milestone", id: String(x.id), title: `◆ ${String(x.title)}`, href: `/app/projects/${x.projectId}` })),
    ];
  };
  const move = (dir: number) => {
    const d = new Date(cursor);
    if (view === "month") d.setMonth(d.getMonth() + dir);
    else if (view === "week") d.setDate(d.getDate() + dir * 7);
    else d.setDate(d.getDate() + dir);
    setCursor(d);
  };
  const weekStart = me?.prefs.weekStart ?? 1;
  const monthCells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (first.getDay() - weekStart + 7) % 7;
    const start = new Date(first); start.setDate(first.getDate() - offset);
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [cursor, weekStart]);
  const weekCells = useMemo(() => {
    const d = new Date(cursor);
    const offset = (d.getDay() - weekStart + 7) % 7;
    d.setDate(d.getDate() - offset);
    return Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return x; });
  }, [cursor, weekStart]);
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const orderedDayNames = [...dayNames.slice(weekStart), ...dayNames.slice(0, weekStart)];

  const renderCell = (d: Date, tall = false) => {
    const ds = iso(d);
    const inMonth = d.getMonth() === cursor.getMonth();
    const isToday = ds === iso(new Date());
    return (
      <div key={ds} className={`rounded-lg border p-1.5 ${tall ? "min-h-[180px]" : "min-h-[92px]"} ${isToday ? "border-accent" : "border-border"} ${inMonth || view !== "month" ? "" : "opacity-40"}`}>
        <p className={`text-xs font-medium ${isToday ? "text-accent" : "text-muted"}`}>{d.getDate()}</p>
        <div className="mt-1 space-y-1">
          {itemsOn(ds).slice(0, tall ? 12 : 4).map((item) => (
            item.kind === "event"
              ? <button key={item.id} className="block w-full truncate rounded bg-accent/15 px-1.5 py-0.5 text-start text-[11px] text-accent"
                  onClick={() => setEditEvent((item as { raw: Record<string, unknown> }).raw)}>{item.title}</button>
              : <Link key={item.id} href={(item as { href: string }).href}
                  className={`block truncate rounded px-1.5 py-0.5 text-[11px] ${item.kind === "milestone" ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>{item.title}</Link>
          ))}
          {itemsOn(ds).length > (tall ? 12 : 4) && <p className="text-[11px] text-muted">+{itemsOn(ds).length - (tall ? 12 : 4)} more</p>}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{t("calendar")}</h1>
        <span className="text-sm text-muted">
          {cursor.toLocaleDateString(me?.prefs.language === "fa" ? "fa-IR" : "en-US", { month: "long", year: "numeric", timeZone: me?.prefs.timezone || "UTC" })}
          {" · "}{me?.prefs.timezone || "UTC"}
        </span>
        <div className="ms-auto flex items-center gap-2">
          <div className="flex rounded-lg border border-border p-0.5" role="tablist" aria-label="Calendar view">
            {(["month", "week", "day", "agenda"] as const).map((v) => (
              <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
                className={`rounded-md px-2.5 py-1.5 text-sm capitalize ${view === v ? "bg-accent/15 font-medium text-accent" : "text-muted"}`}>{v}</button>
            ))}
          </div>
          <button className={btnGhost} aria-label="Previous" onClick={() => move(-1)}><ChevronLeft size={17} /></button>
          <button className={btnGhost} onClick={() => setCursor(new Date())}>Today</button>
          <button className={btnGhost} aria-label="Next" onClick={() => move(1)}><ChevronRight size={17} /></button>
          <button className={btnPrimary} onClick={() => setEventOpen(true)}><Plus size={15} /> Event</button>
        </div>
      </div>
      {loading && <Skeleton rows={4} />}
      {error && <ErrorBox message={error} retry={reload} />}
      {data && view === "month" && (
        <Card>
          <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted">
            {orderedDayNames.map((d) => <span key={d}>{d}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1.5">{monthCells.map((d) => renderCell(d))}</div>
        </Card>
      )}
      {data && view === "week" && (
        <Card>
          <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted">
            {weekCells.map((d) => <span key={iso(d)}>{dayNames[d.getDay()]}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1.5">{weekCells.map((d) => renderCell(d, true))}</div>
        </Card>
      )}
      {data && view === "day" && (
        <Card>
          <h2 className="mb-3 font-semibold">{cursor.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</h2>
          {itemsOn(iso(cursor)).length === 0 && <p className="text-sm text-muted">Nothing scheduled.</p>}
          <ul className="space-y-2 text-sm">
            {itemsOn(iso(cursor)).map((item) => (
              <li key={item.id} className="flex items-center gap-2">
                <Badge tone={item.kind === "event" ? "accent" : item.kind === "milestone" ? "success" : "warning"}>{item.kind}</Badge>
                {item.kind === "event"
                  ? <button className="hover:text-accent" onClick={() => setEditEvent((item as { raw: Record<string, unknown> }).raw)}>{item.title}</button>
                  : <Link className="hover:text-accent" href={(item as { href: string }).href}>{item.title}</Link>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data && view === "agenda" && (
        <Card>
          {(() => {
            const upcoming = [
              ...data.events.map((e) => ({ date: String(e.startsAt).slice(0, 10), title: String(e.title), kind: "event", id: String(e.id), raw: e })),
              ...data.taskDeadlines.map((x) => ({ date: String(x.date).slice(0, 10), title: String(x.title), kind: "task deadline", id: String(x.id), href: `/app/projects/${x.projectId}` })),
              ...data.milestones.map((x) => ({ date: String(x.date).slice(0, 10), title: String(x.title), kind: "milestone", id: String(x.id), href: `/app/projects/${x.projectId}` })),
            ].filter((x) => x.date >= iso(new Date())).sort((a, b) => a.date.localeCompare(b.date));
            if (!upcoming.length) return <Empty title="Nothing upcoming" body="Task deadlines, milestones, and events will appear here." />;
            return (
              <ul className="space-y-2 text-sm">
                {upcoming.map((x) => (
                  <li key={`${x.kind}-${x.id}`} className="flex items-center gap-3">
                    <span className="w-24 shrink-0 font-mono text-xs text-muted">{x.date}</span>
                    <Badge tone={x.kind === "event" ? "accent" : x.kind === "milestone" ? "success" : "warning"}>{x.kind}</Badge>
                    {"href" in x && x.href
                      ? <Link href={x.href} className="hover:text-accent">{x.title}</Link>
                      : <button className="hover:text-accent" onClick={() => setEditEvent((x as { raw: Record<string, unknown> }).raw)}>{x.title}</button>}
                  </li>
                ))}
              </ul>
            );
          })()}
        </Card>
      )}
      {(eventOpen || editEvent) && (
        <EventModal event={editEvent} onClose={() => { setEventOpen(false); setEditEvent(null); }}
          onDone={() => { setEventOpen(false); setEditEvent(null); reload(); toast("Calendar updated"); }} />
      )}
    </div>
  );
}
function EventModal({ event, onClose, onDone }: {
  event: Record<string, unknown> | null; onClose: () => void; onDone: () => void;
}) {
  const { toast } = useApp();
  const today = iso(new Date());
  const [form, setForm] = useState({
    title: String(event?.title || ""), description: String(event?.description || ""),
    date: String(event?.startsAt || today).slice(0, 10),
    start: String(event?.startsAt || "").slice(11, 16) || "09:00",
    end: String(event?.endsAt || "").slice(11, 16) || "10:00",
    allDay: !!event?.allDay,
  });
  const [error, setError] = useState("");
  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const payload = () => ({
    title: form.title, description: form.description, allDay: form.allDay,
    startsAt: form.allDay ? `${form.date}T00:00:00.000Z` : new Date(`${form.date}T${form.start}`).toISOString(),
    endsAt: form.allDay ? `${form.date}T23:59:00.000Z` : new Date(`${form.date}T${form.end}`).toISOString(),
  });
  return (
    <Modal title={event ? "Edit event" : "New event"} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setError("");
        try {
          if (event) await api(`/api/calendar/${event.id}`, { method: "PATCH", body: payload() });
          else await api("/api/calendar", { body: payload() });
          onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <Field label="Title"><input className={inputCls} required value={form.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Description"><textarea className={inputCls} rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Date"><input type="date" className={inputCls} required value={form.date} onChange={(e) => set("date", e.target.value)} /></Field>
          <Field label="Start"><input type="time" className={inputCls} disabled={form.allDay} value={form.start} onChange={(e) => set("start", e.target.value)} /></Field>
          <Field label="End"><input type="time" className={inputCls} disabled={form.allDay} value={form.end} onChange={(e) => set("end", e.target.value)} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.allDay} onChange={(e) => set("allDay", e.target.checked)} /> All day
        </label>
        <p className="text-xs text-muted">Reschedule by changing the date/time. Times are stored in UTC and shown in your timezone preference.</p>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex items-center gap-2">
          {event && (
            <button type="button" className={`${btnGhost} text-error`} onClick={async () => {
              try { await api(`/api/calendar/${event.id}`, { method: "DELETE" }); toast("Event deleted"); onDone(); }
              catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
            }}><Trash2 size={15} /> Delete</button>
          )}
          <span className="ms-auto flex gap-2">
            <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
            <button className={btnPrimary}>{event ? "Save event" : "Create event"}</button>
          </span>
        </div>
      </form>
    </Modal>
  );
}

"use client";
import React, { useState } from "react";
import { api, titleCase } from "@/lib/client";
import { Badge, Card, Empty, ErrorBox, Skeleton, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";
export default function Page() {
  const { t } = useApp();
  const [type, setType] = useState("");
  const { data, error, loading, reload } = useAsync(
    () => api<{ items: Record<string, unknown>[] }>(`/api/activity${type ? `?type=${type}` : ""}`), [type]);
  const types = ["project_created", "task_created", "task_completed", "task_reassigned", "milestone_completed",
    "deliverable_submitted", "deliverable_accepted", "roadmap_updated", "member_invited", "comment", "time_logged"];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{t("activity")}</h1>
        <select className="ms-auto rounded-lg border border-border bg-bg2 px-2 py-2 text-sm" value={type}
          onChange={(e) => setType(e.target.value)} aria-label="Filter activity by type">
          <option value="">All activity types</option>
          {types.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}
        </select>
      </div>
      {loading && <Skeleton rows={4} />}
      {error && <ErrorBox message={error} retry={reload} />}
      {data && data.items.length === 0 && <Empty title="No activity" body="Real events from your projects and workspaces will appear here." />}
      {data && data.items.length > 0 && (
        <Card>
          <ul className="space-y-2.5 text-sm">
            {data.items.map((a) => (
              <li key={String(a.id)} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{String(a.actorName)}</span>
                <span className="text-muted">{String(a.title)}</span>
                {!!a.projectTitle && <Badge>{String(a.projectTitle)}</Badge>}
                <span className="ms-auto text-xs text-muted">{String(a.createdAt).slice(0, 16).replace("T", " ")}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

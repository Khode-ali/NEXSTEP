"use client";
import { DeliverablesPanel } from "@/components/project/deliverables-panel";
import { useApp } from "@/components/shell";
import { api } from "@/lib/client";
import { useAsync } from "@/components/ui";
export default function Page() {
  const { t } = useApp();
  const { data } = useAsync(() => api<{ ai: { configured: boolean } }>("/api/auth/me"));
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("allDeliverables")}</h1>
        <p className="mt-1 text-sm text-muted">Proof of Progress across all your projects. Accepted evidence drives your progress scores.</p>
      </div>
      <DeliverablesPanel aiConfigured={data?.ai.configured} />
    </div>
  );
}

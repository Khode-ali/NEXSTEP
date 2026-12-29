"use client";
import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/client";
import { Badge, Card, Confirm, Empty, ErrorBox, Field, Modal, Skeleton, btnGhost, btnOutline, btnPrimary, inputCls, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";

type WS = Record<string, unknown> & {
  members: Record<string, unknown>[]; invitations: Record<string, unknown>[]; myRole: string;
};
function WorkspacesInner() {
  const { t, toast } = useApp();
  const params = useSearchParams();
  const { data, error, loading, reload } = useAsync(() => api<{ items: WS[] }>("/api/workspaces"));
  const [createOpen, setCreateOpen] = useState(false);
  const [inviteFor, setInviteFor] = useState<WS | null>(null);
  const [deleteFor, setDeleteFor] = useState<WS | null>(null);
  const [joinCode, setJoinCode] = useState(params.get("code") || "");
  useEffect(() => { if (params.get("code")) setJoinCode(params.get("code") || ""); }, [params]);
  const act = async (ws: WS, action: string, body: Record<string, unknown> = {}, msg = "Done") => {
    try { await api(`/api/workspaces/${ws.id}/action`, { body: { action, ...body } }); toast(msg); reload(); }
    catch (e) { toast(e instanceof Error ? e.message : "Failed", "error"); }
  };
  if (loading) return <Skeleton rows={3} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{t("teamWorkspaces")}</h1>
        <button className={`${btnPrimary} ms-auto`} onClick={() => setCreateOpen(true)}><Plus size={15} /> New workspace</button>
      </div>
      <Card>
        <h2 className="font-semibold">Join with an invite code</h2>
        <p className="mt-1 text-sm text-muted">Invitations are shared as codes/links — no email is sent until a mail provider is configured, and we never claim otherwise.</p>
        <form className="mt-3 flex max-w-md gap-2" onSubmit={async (e) => {
          e.preventDefault();
          try {
            const r = await api<{ joined: string; role: string }>("/api/workspaces/accept-invite", { body: { code: joinCode } });
            toast(`Joined "${r.joined}" as ${r.role}`); setJoinCode(""); reload();
          } catch (err) { toast(err instanceof Error ? err.message : "Join failed", "error"); }
        }}>
          <input className={`${inputCls} font-mono uppercase`} placeholder="Invite code" value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)} aria-label="Invite code" />
          <button className={btnPrimary} disabled={!joinCode.trim()}>Join</button>
        </form>
      </Card>
      {(data?.items || []).length === 0 && (
        <Empty title="No workspaces yet" body="Create a workspace to share projects with a team, with server-enforced roles."
          action={<button className={btnPrimary} onClick={() => setCreateOpen(true)}>Create workspace</button>} />
      )}
      <div className="space-y-4">
        {(data?.items || []).map((ws) => (
          <Card key={String(ws.id)}>
            <div className="flex flex-wrap items-center gap-2">
              <Users size={18} className="text-accent" />
              <p className="text-lg font-semibold">{String(ws.name)}</p>
              {!!ws.demo && <Badge tone="warning">DEMO</Badge>}
              <Badge tone="accent">Your role: {ws.myRole}</Badge>
              <Badge>{String(ws.projectCount)} projects</Badge>
              <span className="ms-auto flex gap-2">
                {(ws.myRole === "owner" || ws.myRole === "admin") && (
                  <button className={btnOutline} onClick={() => setInviteFor(ws)}><UserPlus size={15} /> Invite</button>
                )}
                {ws.myRole === "owner" && (
                  <button className={`${btnGhost} text-error`} onClick={() => setDeleteFor(ws)} aria-label="Delete workspace"><Trash2 size={15} /></button>
                )}
              </span>
            </div>
            <ul className="mt-4 space-y-2 text-sm">
              {ws.members.map((m) => (
                <li key={String(m.userId)} className="flex flex-wrap items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/20 font-semibold text-accent">
                    {String(m.name).slice(0, 1).toUpperCase()}
                  </span>
                  <span>{String(m.name)}<span className="block text-xs text-muted">{String(m.email)}</span></span>
                  <span className="ms-auto flex items-center gap-2">
                    {ws.myRole === "owner" && m.role !== "owner" ? (
                      <select className="rounded-lg border border-border bg-bg2 px-2 py-1.5 text-xs" value={String(m.role)}
                        aria-label={`Role for ${m.name}`}
                        onChange={(e) => act(ws, "set-role", { userId: m.userId, role: e.target.value }, "Role updated")}>
                        <option value="admin">admin</option><option value="member">member</option><option value="viewer">viewer</option>
                      </select>
                    ) : <Badge tone="accent">{String(m.role)}</Badge>}
                    {(ws.myRole === "owner" || ws.myRole === "admin") && m.role !== "owner" && (
                      <button className={`${btnGhost} !min-h-0 p-1.5 text-error`} aria-label={`Remove ${m.name}`}
                        onClick={() => act(ws, "remove-member", { userId: m.userId }, "Member removed")}><Trash2 size={14} /></button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {ws.invitations.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <p className="text-sm font-medium">Pending invitations</p>
                <ul className="mt-2 space-y-1.5 text-sm text-muted">
                  {ws.invitations.map((inv) => (
                    <li key={String(inv.id)} className="flex flex-wrap items-center gap-2">
                      <span>{String(inv.email)} · {String(inv.role)}</span>
                      <code className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-xs">{String(inv.code)}</code>
                      <button className={btnGhost} onClick={() => {
                        navigator.clipboard?.writeText(`${window.location.origin}/app/workspaces?code=${inv.code}`);
                        toast("Invite link copied");
                      }}><Copy size={13} /> Copy link</button>
                      {(ws.myRole === "owner" || ws.myRole === "admin") && (
                        <button className={`${btnGhost} text-error`} onClick={() => act(ws, "revoke-invite", { invitationId: inv.id }, "Invitation revoked")}>Revoke</button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        ))}
      </div>
      {createOpen && <CreateWorkspace onClose={() => setCreateOpen(false)} onDone={() => { setCreateOpen(false); reload(); }} />}
      {inviteFor && <InviteMember ws={inviteFor} onClose={() => setInviteFor(null)} onDone={() => { setInviteFor(null); reload(); }} />}
      {deleteFor && (
        <Confirm title="Delete workspace?" body={`"${deleteFor.name}" will be deleted. Its projects become personal projects of their owners.`}
          onClose={() => setDeleteFor(null)}
          onConfirm={async () => { await act(deleteFor, "delete", {}, "Workspace deleted"); }} />
      )}
    </div>
  );
}
function CreateWorkspace({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { toast } = useApp();
  const [name, setName] = useState(""); const [error, setError] = useState("");
  return (
    <Modal title="Create workspace" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try { await api("/api/workspaces", { body: { name } }); toast("Workspace created"); onDone(); }
        catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <Field label="Workspace name"><input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Create workspace</button>
        </div>
      </form>
    </Modal>
  );
}
function InviteMember({ ws, onClose, onDone }: { ws: WS; onClose: () => void; onDone: () => void }) {
  const [email, setEmail] = useState(""); const [role, setRole] = useState("member");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  return (
    <Modal title={`Invite to ${ws.name}`} onClose={onClose}>
      {!result ? (
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault(); setError("");
          try {
            setResult(await api(`/api/workspaces/${ws.id}/action`, { body: { action: "invite", email, role } }));
          } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
        }}>
          <Field label="Email"><input type="email" className={inputCls} required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Role"><select className={inputCls} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer (read-only)</option>
          </select></Field>
          {error && <p className="text-sm text-error">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
            <button className={btnPrimary}>Create invitation</button>
          </div>
        </form>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="rounded-lg bg-warning/10 p-3 text-warning">{String(result.note)}</p>
          <p>Invite code: <code className="rounded bg-surface2 px-2 py-1 font-mono">{String((result.invitation as Record<string, unknown>).code)}</code></p>
          <p>Join link: <code className="break-all rounded bg-surface2 px-2 py-1 font-mono text-xs">{window.location.origin}{String(result.joinPath)}</code></p>
          <div className="flex justify-end gap-2">
            <button className={btnOutline} onClick={() => navigator.clipboard?.writeText(`${window.location.origin}${result.joinPath}`)}>
              <Copy size={14} /> Copy link
            </button>
            <button className={btnPrimary} onClick={onDone}>Done</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
export default function Page() {
  return <Suspense fallback={<Skeleton rows={3} />}><WorkspacesInner /></Suspense>;
}

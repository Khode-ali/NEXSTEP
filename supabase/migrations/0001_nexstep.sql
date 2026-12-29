-- NEXSTEP — Supabase/Postgres schema (production path)
-- Status: [VERIFY] — reviewed, NOT yet applied to a live Supabase project.
-- The tested default is local mode (see README). Apply with:
--   supabase db push   (or paste into the SQL editor)
-- Then verify RLS with multiple users/roles before production use.
-- Note: calendar_events + sessions/password resets are handled by Supabase Auth
-- and a follow-up migration in hosted mode; local mode models them directly.

create extension if not exists pgcrypto;

-- ---------- Tables (27 per spec §24) ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null, email text not null unique, avatar_url text,
  email_verified boolean not null default false,
  plan text not null default 'free' check (plan in ('free','pro','team')),
  onboarded boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null, owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null, role text not null check (role in ('admin','member','viewer')),
  code_hash text not null unique, invited_by uuid references public.profiles(id),
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete set null,
  title text not null, description text not null default '',
  category text not null default 'other',
  status text not null default 'active' check (status in ('active','paused','completed','archived')),
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  color text not null default '#7C8CFF', tags text[] not null default '{}',
  start_date date, target_date date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  text text not null, category text not null, horizon text not null default 'none',
  target_date date, resources text, summary text, outcome text,
  assumptions jsonb not null default '[]', missing_info jsonb not null default '[]',
  challenges jsonb not null default '[]',
  source text not null check (source in ('ai','planner','manual')),
  created_at timestamptz not null default now()
);
create table public.phases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null, description text not null default '', sort_order int not null default 0,
  start_date date, end_date date, created_at timestamptz not null default now()
);
create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  phase_id uuid references public.phases(id) on delete set null,
  title text not null, description text not null default '', due_date date,
  status text not null default 'pending' check (status in ('pending','in_progress','completed','missed')),
  weight numeric not null default 1, sort_order int not null default 0,
  completed_at timestamptz, created_at timestamptz not null default now()
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  milestone_id uuid references public.milestones(id) on delete set null,
  phase_id uuid references public.phases(id) on delete set null,
  title text not null, description text not null default '',
  status text not null default 'todo' check (status in ('backlog','todo','in_progress','blocked','in_review','completed')),
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  assignee_id uuid references public.profiles(id) on delete set null,
  due_date date, estimate_minutes int, actual_minutes int not null default 0,
  labels text[] not null default '{}', expected_output text, acceptance_criteria text,
  sort_order int not null default 0, completed_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table public.task_dependencies (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  depends_on_id uuid not null references public.tasks(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);
create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null, done boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.deliverables (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  milestone_id uuid references public.milestones(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  title text not null, description text not null default '',
  type text not null check (type in ('file','image','document','url','github','website','text','video','other')),
  state text not null default 'not_submitted'
    check (state in ('not_submitted','submitted','under_review','accepted','revision_required')),
  url text, text_content text, storage_path text, notes text,
  submitted_by uuid references public.profiles(id), submitted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.deliverable_reviews (
  id uuid primary key default gen_random_uuid(),
  deliverable_id uuid not null references public.deliverables(id) on delete cascade,
  reviewer_id uuid references public.profiles(id),
  decision text not null check (decision in ('accepted','revision_required','comment')),
  note text not null default '', ai_assessment boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null, created_at timestamptz not null default now()
);
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  deliverable_id uuid references public.deliverables(id) on delete set null,
  filename text not null, mime text not null, size_bytes bigint not null,
  storage_path text not null, created_at timestamptz not null default now()
);
create table public.knowledge_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  title text not null, content text not null default '',
  type text not null check (type in ('note','document','link','reference','research','decision','technical')),
  url text, tags text[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  type text not null, title text not null, resource_type text, resource_id uuid,
  metadata jsonb, created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null, title text not null, body text not null, link text,
  read boolean not null default false, dedupe_key text,
  created_at timestamptz not null default now()
);
create table public.roadmap_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  label text not null, author_id uuid references public.profiles(id),
  snapshot jsonb not null, created_at timestamptz not null default now()
);
create table public.roadmap_changes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version_id uuid not null references public.roadmap_versions(id) on delete cascade,
  description text not null, created_at timestamptz not null default now()
);
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  title text not null, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null, provider text, model text, prompt_template text,
  created_at timestamptz not null default now()
);
create table public.ai_usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null, model text not null, template text not null,
  input_tokens int, output_tokens int, cost_usd numeric,
  latency_ms int not null, status text not null check (status in ('ok','error','unavailable')),
  created_at timestamptz not null default now()
);
create table public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme text not null default 'dark', language text not null default 'en',
  timezone text not null default 'UTC', date_format text not null default 'iso',
  time_format text not null default '24h', week_start int not null default 1,
  notify_deadlines boolean not null default true, notify_assignments boolean not null default true,
  notify_reviews boolean not null default true, notify_invites boolean not null default true,
  email_notifications boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null check (plan in ('free','pro','team')),
  status text not null default 'not_configured',
  provider text, provider_customer_id text, provider_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null, resource text, created_at timestamptz not null default now()
);

-- ---------- Indexes ----------
create index idx_projects_owner on public.projects(owner_id);
create index idx_projects_workspace on public.projects(workspace_id);
create index idx_tasks_project on public.tasks(project_id);
create index idx_tasks_assignee on public.tasks(assignee_id);
create index idx_tasks_due on public.tasks(due_date) where status <> 'completed';
create index idx_deps_task on public.task_dependencies(task_id);
create index idx_deps_depends on public.task_dependencies(depends_on_id);
create index idx_milestones_project on public.milestones(project_id);
create index idx_deliverables_project on public.deliverables(project_id);
create index idx_activity_project on public.activity_events(project_id, created_at desc);
create index idx_notifications_user on public.notifications(user_id, read, created_at desc);
create index idx_knowledge_owner on public.knowledge_items(owner_id);
create index idx_members_user on public.workspace_members(user_id);

-- ---------- Access helpers ----------
create or replace function public.is_workspace_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members where workspace_id = ws and user_id = auth.uid());
$$;
create or replace function public.workspace_role(ws uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from workspace_members where workspace_id = ws and user_id = auth.uid();
$$;
create or replace function public.can_access_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from projects p where p.id = pid and (
      p.owner_id = auth.uid()
      or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = auth.uid())
      or (p.workspace_id is not null and public.is_workspace_member(p.workspace_id))
    )
  );
$$;
create or replace function public.can_write_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from projects p where p.id = pid and (
      p.owner_id = auth.uid()
      or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = auth.uid() and pm.role <> 'viewer')
      or (p.workspace_id is not null and public.workspace_role(p.workspace_id) in ('owner','admin','member'))
    )
  );
$$;

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.goals enable row level security;
alter table public.phases enable row level security;
alter table public.milestones enable row level security;
alter table public.tasks enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.subtasks enable row level security;
alter table public.deliverables enable row level security;
alter table public.deliverable_reviews enable row level security;
alter table public.comments enable row level security;
alter table public.attachments enable row level security;
alter table public.knowledge_items enable row level security;
alter table public.activity_events enable row level security;
alter table public.notifications enable row level security;
alter table public.roadmap_versions enable row level security;
alter table public.roadmap_changes enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_usage_records enable row level security;
alter table public.user_preferences enable row level security;
alter table public.subscriptions enable row level security;
alter table public.audit_logs enable row level security;

create policy profiles_self on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy workspaces_member_read on public.workspaces for select using (owner_id = auth.uid() or public.is_workspace_member(id));
create policy workspaces_owner_write on public.workspaces for insert with check (owner_id = auth.uid());
create policy workspaces_admin_update on public.workspaces for update
  using (public.workspace_role(id) in ('owner','admin'));
create policy workspaces_owner_delete on public.workspaces for delete using (owner_id = auth.uid());
create policy members_read on public.workspace_members for select using (public.is_workspace_member(workspace_id));
create policy members_admin_write on public.workspace_members for all
  using (public.workspace_role(workspace_id) in ('owner','admin'))
  with check (public.workspace_role(workspace_id) in ('owner','admin'));
create policy invitations_admin on public.workspace_invitations for all
  using (public.workspace_role(workspace_id) in ('owner','admin'))
  with check (public.workspace_role(workspace_id) in ('owner','admin'));
create policy projects_read on public.projects for select using (public.can_access_project(id));
create policy projects_insert on public.projects for insert with check (owner_id = auth.uid());
create policy projects_update on public.projects for update using (public.can_write_project(id));
create policy projects_delete on public.projects for delete using (owner_id = auth.uid());
create policy project_members_read on public.project_members for select using (public.can_access_project(project_id));
create policy project_members_write on public.project_members for all
  using (public.can_write_project(project_id)) with check (public.can_write_project(project_id));
create policy goals_self on public.goals for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Project-scoped tables share the same access pattern.
create policy phases_read on public.phases for select using (public.can_access_project(project_id));
create policy phases_write on public.phases for insert with check (public.can_write_project(project_id));
create policy phases_update on public.phases for update using (public.can_write_project(project_id));
create policy phases_delete on public.phases for delete using (public.can_write_project(project_id));
create policy milestones_read on public.milestones for select using (public.can_access_project(project_id));
create policy milestones_write on public.milestones for insert with check (public.can_write_project(project_id));
create policy milestones_update on public.milestones for update using (public.can_write_project(project_id));
create policy milestones_delete on public.milestones for delete using (public.can_write_project(project_id));
create policy tasks_read on public.tasks for select using (public.can_access_project(project_id));
create policy tasks_write on public.tasks for insert with check (public.can_write_project(project_id));
create policy tasks_update on public.tasks for update using (public.can_write_project(project_id));
create policy tasks_delete on public.tasks for delete using (public.can_write_project(project_id));
create policy deps_read on public.task_dependencies for select using (public.can_access_project(project_id));
create policy deps_write on public.task_dependencies for all
  using (public.can_write_project(project_id)) with check (public.can_write_project(project_id));
create policy subtasks_all on public.subtasks for all
  using (exists (select 1 from public.tasks t where t.id = task_id and public.can_access_project(t.project_id)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.can_write_project(t.project_id)));
create policy deliverables_read on public.deliverables for select using (public.can_access_project(project_id));
create policy deliverables_write on public.deliverables for insert with check (public.can_write_project(project_id));
create policy deliverables_update on public.deliverables for update using (public.can_write_project(project_id));
create policy deliverables_delete on public.deliverables for delete using (public.can_write_project(project_id));
create policy reviews_all on public.deliverable_reviews for all
  using (exists (select 1 from public.deliverables d where d.id = deliverable_id and public.can_access_project(d.project_id)))
  with check (exists (select 1 from public.deliverables d where d.id = deliverable_id and public.can_write_project(d.project_id)));
create policy comments_read on public.comments for select using (public.can_access_project(project_id));
create policy comments_write on public.comments for insert with check (public.can_write_project(project_id) and author_id = auth.uid());
create policy attachments_read on public.attachments for select
  using (owner_id = auth.uid() or (project_id is not null and public.can_access_project(project_id)));
create policy attachments_write on public.attachments for insert with check (owner_id = auth.uid());
create policy knowledge_all on public.knowledge_items for all
  using (owner_id = auth.uid()
    or (workspace_id is not null and public.is_workspace_member(workspace_id))
    or (project_id is not null and public.can_access_project(project_id)))
  with check (owner_id = auth.uid());
create policy activity_read on public.activity_events for select
  using (actor_id = auth.uid()
    or (project_id is not null and public.can_access_project(project_id))
    or (workspace_id is not null and public.is_workspace_member(workspace_id)));
create policy activity_insert on public.activity_events for insert with check (actor_id = auth.uid());
create policy notifications_self on public.notifications for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy roadmap_versions_read on public.roadmap_versions for select using (public.can_access_project(project_id));
create policy roadmap_versions_write on public.roadmap_versions for insert with check (public.can_write_project(project_id));
create policy roadmap_changes_read on public.roadmap_changes for select using (public.can_access_project(project_id));
create policy roadmap_changes_write on public.roadmap_changes for insert with check (public.can_write_project(project_id));
create policy ai_conversations_self on public.ai_conversations for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ai_messages_self on public.ai_messages for all
  using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = auth.uid()));
create policy ai_usage_self on public.ai_usage_records for select using (user_id = auth.uid());
create policy prefs_self on public.user_preferences for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy subscriptions_self on public.subscriptions for select using (user_id = auth.uid());
create policy audit_self on public.audit_logs for select using (actor_id = auth.uid());

-- ---------- Storage (private bucket) ----------
-- Run after creating a private bucket named 'nexstep-files' in the dashboard:
-- insert into storage.buckets (id, name, public) values ('nexstep-files','nexstep-files',false);
-- create policy "nexstep files owner read" on storage.objects for select
--   using (bucket_id = 'nexstep-files' and (storage.foldername(name))[1] = auth.uid()::text);
-- create policy "nexstep files owner write" on storage.objects for insert
--   with check (bucket_id = 'nexstep-files' and (storage.foldername(name))[1] = auth.uid()::text);
-- Shared-project files should be served via short-lived signed URLs minted
-- by the server after an authorization check, never public URLs.

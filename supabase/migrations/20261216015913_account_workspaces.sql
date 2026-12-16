-- Account-owned workspace, including embedded recordings. Clients use optimistic
-- concurrency so a stale offline device cannot replace a newer revision.
create table public.loam_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object' and
    payload ?& array['profile','ideas','chat_sessions','drafts','version'] and
    payload->>'version' = '1' and
    jsonb_typeof(payload->'profile') = 'object' and
    jsonb_typeof(payload->'ideas') = 'array' and
    jsonb_typeof(payload->'chat_sessions') = 'array' and
    jsonb_typeof(payload->'drafts') = 'object'
  )
);
alter table public.loam_workspaces enable row level security;
revoke all on public.loam_workspaces from public, anon, authenticated;
grant select, insert (owner_id,payload), update (revision,payload)
  on public.loam_workspaces to authenticated;
create policy read_own_workspace on public.loam_workspaces
  for select to authenticated using (owner_id = (select auth.uid()));
create policy create_own_workspace on public.loam_workspaces
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy edit_own_workspace on public.loam_workspaces
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

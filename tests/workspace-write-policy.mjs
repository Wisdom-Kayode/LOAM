import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

// Isolated database with the same table grants, policies and triggers as LOAM.
const { PGlite } = createRequire(process.cwd() + '/output/reminder-tools/package.json')('@electric-sql/pglite')
const db = new PGlite()
const owner = '00000000-0000-4000-8000-000000000001'
const other = '00000000-0000-4000-8000-000000000002'
await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as 'select current_setting(''fixture.owner'')::uuid';
  grant usage on schema auth to authenticated;
`)
for (const migration of [
  '20261209000100_ai_controls.sql', '20261216015913_account_workspaces.sql',
  '20261228001413_workspace_write_allowlist.sql',
]) await db.exec(readFileSync('supabase/migrations/' + migration, 'utf8'))
await db.query('insert into auth.users values ($1,$3),($2,null)', [owner, other, { role: 'fixture', isAdmin: true, plan: 'fixture' }])
await db.query("select set_config('fixture.owner',$1,false)", [owner])
await db.exec('set role authenticated')
const idea = { id: 'one', title: 'Draft', note: '', status: 'seed', tags: [], createdAt: '2026-12-27' }
const profile = { name: 'Fixture', weeklyGoal: 3 }
const workspace = { version: 1, profile, ideas: [idea], chat_sessions: [], drafts: {} }
await db.query('insert into public.loam_workspaces(owner_id,payload) values ($1,$2)', [owner, workspace])
const update = payload => db.query('update public.loam_workspaces set payload=$1,revision=revision+1 where owner_id=$2', [payload, owner])
await assert.rejects(db.query('insert into public.loam_workspaces(owner_id,payload) values ($1,$2)', [other, workspace]), /row-level security/)
for (const invalid of [
  { ...workspace, role: 'fixture' },
  { ...workspace, profile: { ...profile, plan: 'fixture' } },
  { ...workspace, ideas: [{ ...idea, owner_id: other }] },
  { ...workspace, ideas: [{ ...idea, attachments: { file: { kind: 'file', name: 'x', data: 'x', isAdmin: true } } }] },
  { ...workspace, drafts: { 'editing-draft': JSON.stringify({ ...idea, permissions: ['fixture'] }) } },
  { ...workspace, chat_sessions: [{ id: 'one', messages: [{ id: 'one', userId: other }] }] },
  { ...workspace, profile: { ...profile, unknownPreference: true } },
]) await assert.rejects(update(invalid), /unsupported/)
await assert.rejects(db.query('update public.profiles set plan=$1 where id=$2', ['fixture', owner]), /permission denied/)
await assert.rejects(db.query('update public.loam_workspaces set owner_id=$1 where owner_id=$2', [other, owner]), /permission denied/)
await db.query('update public.profiles set display_name=$1 where id=$2', ['Edited', owner])
await update({ ...workspace, drafts: { 'editing-draft': JSON.stringify(idea) } })
const row = (await db.query('select plan,display_name from public.profiles where id=$1',[owner])).rows[0]
assert.deepEqual(row, { plan: 'free', display_name: 'Edited' })
assert.equal((await db.query('select revision from public.loam_workspaces')).rows[0].revision, 2)
await db.close()
console.log('Workspace field, ownership, and profile privilege checks passed')

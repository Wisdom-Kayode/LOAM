// Run with @electric-sql/pglite in an isolated test prefix (see docs).
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const {PGlite}=createRequire(process.cwd()+'/output/reminder-tools/package.json')('@electric-sql/pglite')
const db=new PGlite()
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create table auth.users(id uuid primary key);
create table public.loam_workspaces(owner_id uuid primary key,payload jsonb);`)
await db.exec(readFileSync('supabase/migrations/20261219000100_post_reminders.sql','utf8'))
await db.exec(readFileSync('supabase/migrations/20261226061404_keep_recent_due_reminders.sql','utf8'))
const owner='00000000-0000-4000-8000-000000000001'
await db.query('insert into auth.users values ($1)',[owner])
const idea={id:'i1',title:'Post',scheduledFor:'2035-03-11',scheduledTime:'09:30',scheduleZone:'America/New_York'}
const save=async item=>db.query('insert into loam_workspaces values ($1,$2) on conflict(owner_id) do update set payload=excluded.payload',[owner,JSON.stringify({ideas:[item]})])
const count=async()=> (await db.query('select * from loam_alerts')).rows.length
await save(idea)
assert.equal(await count(),0)
await db.query("insert into loam_devices(endpoint,owner_id,keys,zone) values ('fixture',$1,'{}','UTC')",[owner])
assert.equal(await count(),2)
assert.equal((await db.query('select extract(epoch from due_at-send_at)/3600 as hours from loam_alerts where advance')).rows[0].hours*1,23)
await save({...idea,scheduledTime:'14:00'})
assert.equal(await count(),2)
await save({...idea,status:'posted'})
assert.equal(await count(),0)
await save({...idea,isDeleted:true})
assert.equal(await count(),0)
await save({...idea,scheduledFor:'invalid'})
assert.equal(await count(),0)
await save({id:'old',reminderAt:'2035-12-01T11:30'})
assert.equal(await count(),1)
await db.exec("update loam_alerts set next_try=now(), send_at=now()")
const claim=async()=> (await db.query('select * from loam_claim_alerts()')).rows.length
assert.equal(await claim(),1)
assert.equal(await claim(),0)
const recent = (await db.query("select to_char(now() at time zone 'UTC' - interval '2 minutes', 'YYYY-MM-DD\"T\"HH24:MI') as wall")).rows[0].wall
const late = { id: 'late', scheduledFor: recent.slice(0,10), scheduledTime: recent.slice(11), scheduleZone:'UTC' }
await save(late)
assert.equal(await count(),1)
assert.equal(await claim(),1)
await db.exec("update loam_alerts set sent=true where idea_id='late'")
await save({...late,title:'Edited after delivery'})
assert.equal(await count(),1)
assert.equal(await claim(),0)
await save({...late,scheduledFor:'2000-01-01'})
assert.equal(await count(),0)
await db.exec("delete from loam_devices")
assert.equal(await count(),0)
await db.close()
console.log('Queue, DST, rescheduling, cancellation, legacy reminders and claim tests passed')

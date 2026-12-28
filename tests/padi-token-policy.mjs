import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { setTimeout } from 'node:timers/promises'

const testDatabase = new URL(process.env.PADI_TEST_DATABASE_URL ?? 'postgresql://127.0.0.1/required')
assert.equal(testDatabase.hostname, '127.0.0.1')
assert.equal(testDatabase.pathname, '/padi_token_test', 'Use a disposable local fixture database')
const { Pool } = createRequire(new URL('../output/padi-pg/package.json', import.meta.url))('pg')
const pool = new Pool({ connectionString: testDatabase.href })
const owner = randomUUID()
const secondOwner = randomUUID()
const legacyOwner = randomUUID()
const burstOwner = randomUUID()
const dailyOwner = randomUUID()
const budget = 1000000

const migration = name => readFileSync(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8')
const denied = { code: '42501' }
const reserveSql = 'select public.loam_reserve_ai($1,$2,$3,$4,$5,$6,$7,$8) as admission'
async function reserve(client, { user = owner, tier = 'haiku', tokens = 1000, key = randomUUID(), spend = budget } = {}) {
  const id = randomUUID()
  const { rows } = await client.query(reserveSql, [id, user, 'brainstorm', tier, 100, spend, tokens, key])
  return { id, admission: rows[0].admission }
}

const finish = (client, id, user, tokens = 8000) =>
  client.query('select public.loam_finish_ai($1,$2,400,100,50,$3)', [id, user, tokens])

async function accountTokens(client, user) {
  const { rows } = await client.query('select sum(budget_tokens)::integer as total from public.ai_usage_daily where user_id=$1', [user])
  return rows[0].total
}

const admin = await pool.connect()
const worker = await pool.connect()
const concurrent = await pool.connect()
const ordinary = await pool.connect()
try {
  const empty = await admin.query("select to_regclass('public.ai_usage_daily') as present")
  assert.equal(empty.rows[0].present, null, 'The fixture database must be empty')
  await admin.query(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    grant usage on schema auth to authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  `)
  await admin.query(migration('20261209000100_ai_controls.sql'))
  await admin.query('insert into auth.users select unnest($1::uuid[])', [[owner, secondOwner, legacyOwner, burstOwner, dailyOwner]])
  await worker.query('set role service_role')
  await concurrent.query('set role service_role')
  const previous = randomUUID()
  const outstanding = randomUUID()
  const legacyReserve = id => worker.query(
    "select public.loam_reserve_ai($1,$2,'brainstorm','haiku',120,$3) as admission",
    [id, legacyOwner, budget],
  )
  assert.equal((await legacyReserve(previous)).rows[0].admission, 'ok')
  await worker.query('select public.loam_finish_ai($1,$2,10,5,20)', [previous, legacyOwner])
  assert.equal((await legacyReserve(outstanding)).rows[0].admission, 'ok')
  await admin.query(migration('20261228010102_padi_daily_token_budget.sql'))
  assert.equal(await accountTokens(worker, legacyOwner), 1215)
  await worker.query('select public.loam_finish_ai($1,$2,42,30,20)', [outstanding, legacyOwner])
  assert.equal(await accountTokens(worker, legacyOwner), 215)
  assert.equal((await legacyReserve(randomUUID())).rows[0].admission, 'ok')
  assert.equal(await accountTokens(worker, legacyOwner), 1415)

  const key = randomUUID()
  await worker.query('begin')
  let first
  let pending
  try {
    first = await reserve(worker, { tokens: 30000, key })
    assert.equal(first.admission, 'ok')
    pending = reserve(concurrent, { tier: 'sonnet', tokens: 20000 })
    let waiting = false
    for (let check = 0; check < 50 && !waiting; check++) {
      const { rows } = await admin.query('select wait_event from pg_stat_activity where pid=$1', [concurrent.processID])
      waiting = rows[0]?.wait_event === 'advisory'
      if (!waiting) await setTimeout(20)
    }
    assert.ok(waiting, 'The other connection must wait on the account lock')
    await worker.query('commit')
  } catch (error) {
    await worker.query('rollback')
    await pending?.catch(() => {})
    throw error
  }
  assert.equal((await pending).admission, 'tokens')
  assert.equal(await accountTokens(worker, owner), 30000)
  assert.equal((await reserve(concurrent, { key })).admission, 'duplicate')
  assert.equal((await reserve(concurrent, { key, user: secondOwner })).admission, 'ok')
  await finish(worker, first.id, secondOwner)
  assert.equal(await accountTokens(worker, owner), 30000)
  await finish(worker, first.id, owner)
  await finish(concurrent, first.id, owner, 9999)
  assert.equal(await accountTokens(worker, owner), 8000)
  assert.equal((await reserve(worker, { tier: 'sonnet', tokens: 32000 })).admission, 'ok')
  assert.equal((await reserve(concurrent, { tokens: 1 })).admission, 'tokens')

  await ordinary.query('set role authenticated')
  await ordinary.query("select set_config('request.jwt.claim.sub', $1, false)", [owner])
  const visibleUsage = await ordinary.query('select distinct user_id from public.ai_usage_daily')
  assert.deepEqual(visibleUsage.rows.map(row => row.user_id), [owner])
  await assert.rejects(ordinary.query(reserveSql, [randomUUID(), secondOwner, 'brainstorm', 'haiku', 100, budget, 1, key]), denied)
  await assert.rejects(ordinary.query("select public.loam_reserve_ai($1,$2,'brainstorm','haiku',100,$3)", [randomUUID(), owner, budget]), denied)
  await assert.rejects(finish(ordinary, first.id, owner), denied)
  await assert.rejects(ordinary.query('select public.loam_finish_ai($1,$2,400,100,50)', [first.id, owner]), denied)
  await assert.rejects(ordinary.query('update public.ai_usage_daily set budget_tokens=0'), denied)
  await assert.rejects(ordinary.query("update public.profiles set plan='admin'"), denied)
  assert.equal((await ordinary.query('select plan from public.profiles')).rows[0].plan, 'free')
  assert.equal(await accountTokens(worker, owner), 40000)

  for (let index = 0; index < 8; index++) {
    assert.equal((await reserve(worker, { user: burstOwner, tokens: 1 })).admission, 'ok')
  }
  assert.equal((await reserve(worker, { user: burstOwner, tokens: 1 })).admission, 'burst')
  await admin.query("update public.plan_limits set haiku_daily=1 where plan='free'")
  assert.equal((await reserve(worker, { user: dailyOwner, tokens: 1 })).admission, 'ok')
  assert.equal((await reserve(worker, { user: dailyOwner, tokens: 1 })).admission, 'daily')
  assert.equal((await reserve(worker, { user: dailyOwner, tier: 'sonnet', tokens: 1, spend: 1 })).admission, 'budget')
  console.log('Padi SQL passed legacy backfill, concurrent cross-tier admission, duplicate handling, ownership, privileges and existing request/spend limits.')
} finally {
  for (const client of [ordinary, concurrent, worker, admin]) client.release()
  await pool.end()
}

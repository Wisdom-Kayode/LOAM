alter table public.plan_limits
  add column tokens_daily bigint not null default 40000 check (tokens_daily >= 0);
alter table public.ai_usage_daily
  add column budget_tokens bigint not null default 0 check (budget_tokens >= 0);
alter table public.ai_request_log
  add column reserved_tokens bigint not null default 0 check (reserved_tokens >= 0),
  add column request_key uuid;
create unique index ai_request_log_user_request_key
  on public.ai_request_log (user_id, request_key) where request_key is not null;

-- Older reservations only have a cost quote. Ten tokens per micro-dollar
-- is the upper bound at the lowest input rate used by the old worker.
update public.ai_request_log
set reserved_tokens = reserved_cost * 10
where status = 'pending';

update public.ai_usage_daily set budget_tokens = input_tokens + output_tokens;
with pending as (
  select user_id, day, tier, sum(reserved_tokens) as tokens
  from public.ai_request_log where status = 'pending'
  group by user_id, day, tier
)
update public.ai_usage_daily as usage
set budget_tokens = usage.budget_tokens + pending.tokens
from pending
where usage.user_id = pending.user_id and usage.day = pending.day and usage.tier = pending.tier;

create function public.loam_reserve_ai(
  p_id uuid, p_user uuid, p_feature text, p_tier text, p_cost bigint, p_budget bigint,
  p_tokens bigint, p_request_key uuid
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  daily_limit integer;
  token_limit bigint;
  used integer;
  used_tokens bigint;
begin
  if p_cost is null or p_cost <= 0 or p_budget is null or p_budget <= 0
    or p_tokens is null or p_tokens <= 0 or p_tier is null or p_tier not in ('haiku', 'sonnet')
    or p_feature is null or p_feature not in ('brainstorm', 'script') then
    raise exception 'Invalid reservation';
  end if;

  -- Admission and settlement for every tier share one lock per account.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 5174));
  if p_request_key is not null and exists (
    select 1 from public.ai_request_log where user_id = p_user and request_key = p_request_key
  ) then return 'duplicate'; end if;
  if (select count(*) from public.ai_request_log
      where user_id = p_user and created_at > clock_timestamp() - interval '60 seconds') >= 8 then
    return 'burst';
  end if;

  select case p_tier when 'haiku' then haiku_daily else sonnet_daily end, tokens_daily
    into daily_limit, token_limit
  from public.plan_limits
  where plan in ('free', (select plan from public.profiles where id = p_user))
  order by (plan = 'free') limit 1;

  select request_count into used from public.ai_usage_daily
  where user_id = p_user and day = today and tier = p_tier;
  if coalesce(used, 0) >= coalesce(daily_limit, 0) then return 'daily'; end if;

  select coalesce(sum(budget_tokens), 0) into used_tokens from public.ai_usage_daily
  where user_id = p_user and day = today;
  if p_tokens > coalesce(token_limit, 0) - used_tokens then return 'tokens'; end if;
  if p_cost > p_budget then return 'budget'; end if;

  insert into public.ai_global_daily as g values (today, p_cost)
  on conflict (day) do update set est_cost_micro_usd = g.est_cost_micro_usd + p_cost
  where g.est_cost_micro_usd <= p_budget - p_cost;
  if not found then return 'budget'; end if;

  insert into public.ai_usage_daily as usage (user_id, day, tier, request_count, budget_tokens)
  values (p_user, today, p_tier, 1, p_tokens)
  on conflict (user_id, day, tier) do update
    set request_count = usage.request_count + 1, budget_tokens = usage.budget_tokens + p_tokens;
  insert into public.ai_request_log (id, user_id, day, feature, tier, reserved_cost, reserved_tokens, request_key)
  values (p_id, p_user, today, p_feature, p_tier, p_cost, p_tokens, p_request_key);
  return 'ok';
end $$;

create function public.loam_finish_ai(
  p_id uuid, p_user uuid, p_in integer, p_out integer, p_cost bigint, p_tokens bigint
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  request public.ai_request_log%rowtype;
  charged_tokens bigint;
begin
  if p_cost is null or p_cost < 0 or p_tokens < 0 or p_in < 0 or p_out < 0 then
    raise exception 'Invalid settlement';
  end if;
  charged_tokens := greatest(coalesce(p_tokens, p_cost * 10), coalesce(p_in::bigint, 0) + coalesce(p_out::bigint, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 5174));
  update public.ai_request_log
  set status = case when p_in is null then 'error' else 'ok' end,
      input_tokens = p_in, output_tokens = p_out
  where id = p_id and user_id = p_user and status = 'pending'
  returning * into request;
  if not found then return; end if;

  update public.ai_global_daily
  set est_cost_micro_usd = est_cost_micro_usd - request.reserved_cost + p_cost
  where day = request.day;

  update public.ai_usage_daily
  set request_count = request_count - case when p_in is null then 1 else 0 end,
      input_tokens = input_tokens + coalesce(p_in, 0),
      output_tokens = output_tokens + coalesce(p_out, 0),
      budget_tokens = budget_tokens - request.reserved_tokens + charged_tokens
  where user_id = p_user and day = request.day and tier = request.tier;
end $$;

-- Keep the previous worker callable during rollout. Its cost quote still
-- reserves tokens conservatively, so it shares the same daily ceiling.
create or replace function public.loam_reserve_ai(
  p_id uuid, p_user uuid, p_feature text, p_tier text, p_cost bigint, p_budget bigint
) returns text language sql security invoker set search_path = '' as $$
  select public.loam_reserve_ai(p_id, p_user, p_feature, p_tier, p_cost, p_budget, p_cost * 10, null::uuid);
$$;

create or replace function public.loam_finish_ai(
  p_id uuid, p_user uuid, p_in integer, p_out integer, p_cost bigint
) returns void language sql security invoker set search_path = '' as $$
  select public.loam_finish_ai(p_id, p_user, p_in, p_out, p_cost, null::bigint);
$$;

revoke all on function public.loam_reserve_ai(uuid,uuid,text,text,bigint,bigint,bigint,uuid),
  public.loam_finish_ai(uuid,uuid,integer,integer,bigint,bigint),
  public.loam_reserve_ai(uuid,uuid,text,text,bigint,bigint),
  public.loam_finish_ai(uuid,uuid,integer,integer,bigint) from public, anon, authenticated;
grant execute on function public.loam_reserve_ai(uuid,uuid,text,text,bigint,bigint,bigint,uuid),
  public.loam_finish_ai(uuid,uuid,integer,integer,bigint,bigint),
  public.loam_reserve_ai(uuid,uuid,text,text,bigint,bigint),
  public.loam_finish_ai(uuid,uuid,integer,integer,bigint) to service_role;

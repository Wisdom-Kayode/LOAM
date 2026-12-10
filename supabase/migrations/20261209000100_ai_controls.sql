create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  plan text not null default 'free',
  created_at timestamptz not null default now()
);
create table public.plan_limits (
  plan text primary key,
  haiku_daily integer not null check (haiku_daily >= 0),
  sonnet_daily integer not null check (sonnet_daily >= 0)
);
insert into public.plan_limits values ('free', 40, 5);

create table public.ai_usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  tier text not null check (tier in ('haiku', 'sonnet')),
  request_count integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  primary key (user_id, day, tier)
);
create table public.ai_global_daily (
  day date primary key,
  est_cost_micro_usd bigint not null default 0
);
create table public.ai_request_log (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  created_at timestamptz not null default clock_timestamp(),
  feature text not null,
  tier text not null,
  status text not null default 'pending',
  reserved_cost bigint not null,
  input_tokens integer,
  output_tokens integer
);
create index ai_request_log_user_time on public.ai_request_log (user_id, created_at desc);

do $$
declare name text;
begin
  foreach name in array array['profiles', 'plan_limits', 'ai_usage_daily', 'ai_global_daily', 'ai_request_log']
  loop
    execute format('alter table public.%I enable row level security', name);
    execute format('alter table public.%I force row level security', name);
    execute format('revoke all on public.%I from public, anon, authenticated', name);
    execute format('grant select, insert, update, delete on public.%I to service_role', name);
  end loop;
end $$;

grant select on public.profiles, public.ai_usage_daily, public.plan_limits to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy own_profile on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_profile_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy own_usage on public.ai_usage_daily for select to authenticated using (user_id = (select auth.uid()));
create policy read_limits on public.plan_limits for select to authenticated using ((select auth.uid()) is not null);

create function public.loam_create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke all on function public.loam_create_profile() from public, anon, authenticated;
create trigger loam_create_profile after insert on auth.users
for each row execute function public.loam_create_profile();
insert into public.profiles (id) select id from auth.users on conflict do nothing;

create function public.loam_reserve_ai(
  p_id uuid, p_user uuid, p_feature text, p_tier text, p_cost bigint, p_budget bigint
) returns text language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'utc')::date;
  daily_limit integer;
  used integer;
begin
  if p_cost <= 0 or p_budget <= 0 or p_tier not in ('haiku', 'sonnet') then
    raise exception 'Invalid reservation';
  end if;

  -- Every reservation for a user shares this lock, including across tiers.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 5174));
  if (select count(*) from public.ai_request_log
      where user_id = p_user and created_at > clock_timestamp() - interval '60 seconds') >= 8 then
    return 'burst';
  end if;

  select case p_tier when 'haiku' then haiku_daily else sonnet_daily end into daily_limit
  from public.plan_limits
  where plan in ('free', (select plan from public.profiles where id = p_user))
  order by (plan = 'free') limit 1;

  select request_count into used from public.ai_usage_daily
  where user_id = p_user and day = today and tier = p_tier;
  if coalesce(used, 0) >= coalesce(daily_limit, 0) then return 'daily'; end if;
  if p_cost > p_budget then return 'budget'; end if;

  insert into public.ai_global_daily as g values (today, p_cost)
  on conflict (day) do update set est_cost_micro_usd = g.est_cost_micro_usd + p_cost
  where g.est_cost_micro_usd <= p_budget - p_cost;
  if not found then return 'budget'; end if;

  insert into public.ai_usage_daily as u (user_id, day, tier, request_count)
  values (p_user, today, p_tier, 1)
  on conflict (user_id, day, tier) do update set request_count = u.request_count + 1;

  insert into public.ai_request_log (id, user_id, day, feature, tier, reserved_cost)
  values (p_id, p_user, today, p_feature, p_tier, p_cost);
  return 'ok';
end $$;

create function public.loam_finish_ai(
  p_id uuid, p_user uuid, p_in integer, p_out integer, p_cost bigint
) returns void language plpgsql security definer set search_path = '' as $$
declare request public.ai_request_log%rowtype;
begin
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
      output_tokens = output_tokens + coalesce(p_out, 0)
  where user_id = p_user and day = request.day and tier = request.tier;
end $$;

revoke all on function public.loam_reserve_ai(uuid,uuid,text,text,bigint,bigint),
  public.loam_finish_ai(uuid,uuid,integer,integer,bigint) from public, anon, authenticated;
grant execute on function public.loam_reserve_ai(uuid,uuid,text,text,bigint,bigint),
  public.loam_finish_ai(uuid,uuid,integer,integer,bigint) to service_role;

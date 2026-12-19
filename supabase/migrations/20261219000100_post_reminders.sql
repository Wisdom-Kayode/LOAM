-- Only the authenticated Edge Function manages subscriptions. Never expose endpoints to clients.
create table public.loam_devices (
  endpoint text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  keys jsonb not null,
  zone text not null,
  created_at timestamptz not null default now()
);
create index loam_devices_owner on public.loam_devices(owner_id);
create table public.loam_alerts (
  endpoint text references public.loam_devices(endpoint) on delete cascade,
  idea_id text not null,
  advance boolean not null,
  due_at timestamptz not null,
  send_at timestamptz not null,
  title text not null,
  next_try timestamptz not null,
  attempts int not null default 0,
  sent boolean not null default false,
  primary key(endpoint,idea_id,advance,due_at)
);
create index loam_pending on public.loam_alerts(next_try) where not sent;
alter table public.loam_devices enable row level security;
alter table public.loam_alerts enable row level security;
revoke all on public.loam_devices, public.loam_alerts from public, anon, authenticated;
grant select,insert,update,delete on public.loam_devices, public.loam_alerts to service_role;

create function public.loam_refresh_alerts(p_endpoint text,p_zone text,p_ideas jsonb)
returns void language plpgsql set search_path='' as $$
declare
  i jsonb;
  wall timestamp;
  due timestamptz;
  early timestamptz;
  zone_name text;
  keep text[] := '{}';
begin
  for i in select value from jsonb_array_elements(p_ideas) loop
    if i->>'status'='posted' or i->>'isDeleted'='true' or coalesce(i->>'id','')='' then continue; end if;
    begin
      zone_name := coalesce(nullif(i->>'scheduleZone',''),p_zone);
      if nullif(i->>'scheduledFor','') is not null then
        wall := ((i->>'scheduledFor')||'T'||coalesce(nullif(i->>'scheduledTime',''),'09:00'))::timestamp;
        early := (wall - interval '1 day') at time zone zone_name;
      else
        wall := (i->>'reminderAt')::timestamp;
        early := null;
      end if;
      due := wall at time zone zone_name;
      if i#>>'{scheduledAlerts,local}' = to_char(wall,'YYYY-MM-DD"T"HH24:MI') and early is not null then
        due := coalesce((i#>>'{scheduledAlerts,due}')::timestamptz,due);
        early := coalesce((i#>>'{scheduledAlerts,advance}')::timestamptz,early);
      end if;
      if due is null or not isfinite(due) or due < now()-interval '30 minutes' then continue; end if;
      keep := array_append(keep,(i->>'id')||'/'||extract(epoch from due)::text);
      insert into public.loam_alerts(endpoint,idea_id,advance,due_at,send_at,title,next_try)
        select p_endpoint,i->>'id',a,due,t,left(coalesce(nullif(i->>'title',''),'Scheduled post'),100),t
        from (values (true,early),(false,due)) v(a,t)
        where t >= date_trunc('minute',now()) and isfinite(t)
        on conflict(endpoint,idea_id,advance,due_at) do update set title=excluded.title;
    exception when data_exception then continue;
    end;
  end loop;
  delete from public.loam_alerts where endpoint=p_endpoint
    and not ((idea_id||'/'||extract(epoch from due_at)::text)=any(keep));
end $$;
revoke all on function public.loam_refresh_alerts(text,text,jsonb) from public,anon,authenticated;

create schema if not exists loam_private;
revoke all on schema loam_private from public,anon,authenticated;
create function loam_private.loam_alert_trigger() returns trigger language plpgsql security definer set search_path='' as $$
declare d record;
begin
  if tg_table_name='loam_devices' then
    if tg_op='UPDATE' and old.owner_id<>new.owner_id then
      delete from public.loam_alerts where endpoint=new.endpoint;
    end if;
    perform public.loam_refresh_alerts(new.endpoint,new.zone,
      (select payload->'ideas' from public.loam_workspaces where owner_id=new.owner_id));
  elsif tg_op='DELETE' then
    delete from public.loam_alerts where endpoint in (select endpoint from public.loam_devices where owner_id=old.owner_id);
  else
    for d in select endpoint,zone from public.loam_devices where owner_id=new.owner_id loop
      perform public.loam_refresh_alerts(d.endpoint,d.zone,new.payload->'ideas');
    end loop;
  end if;
  return null;
end $$;
revoke all on function loam_private.loam_alert_trigger() from public,anon,authenticated;
create trigger loam_alert_subscription after insert or update on public.loam_devices
for each row execute function loam_private.loam_alert_trigger();
create trigger loam_alert_schedule after insert or update of payload or delete on public.loam_workspaces
for each row execute function loam_private.loam_alert_trigger();

create function public.loam_claim_alerts() returns setof jsonb language sql set search_path='' as $$
  with batch as (
    select ctid from public.loam_alerts where not sent and next_try<=now()
      and send_at>now()-interval '30 minutes' and attempts<5
    order by next_try limit 40 for update skip locked
  ), claimed as (
    update public.loam_alerts set next_try=now()+interval '2 minutes', attempts=attempts+1
    where ctid in (select ctid from batch) returning *
  )
  select to_jsonb(c)||jsonb_build_object('keys',d.keys,'zone',d.zone)
    from claimed c join public.loam_devices d using(endpoint)
$$;
revoke all on function public.loam_claim_alerts() from public,anon,authenticated;
grant execute on function public.loam_claim_alerts() to service_role;

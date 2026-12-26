create or replace function public.loam_refresh_alerts(p_endpoint text,p_zone text,p_ideas jsonb)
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
      if due is null or not isfinite(due) or due <= now()-interval '30 minutes' then continue; end if;
      keep := array_append(keep,(i->>'id')||'/'||extract(epoch from due)::text);
      -- A workspace can sync after the due minute. Keep the original time so
      -- the claim window and the reminder identity still use the actual due time.
      insert into public.loam_alerts(endpoint,idea_id,advance,due_at,send_at,title,next_try)
        select p_endpoint,i->>'id',a,due,t,left(coalesce(nullif(i->>'title',''),'Scheduled post'),100),t
        from (values (true,early),(false,due)) v(a,t)
        where isfinite(t) and (not a or t >= date_trunc('minute',now()))
        on conflict(endpoint,idea_id,advance,due_at) do update set title=excluded.title;
    exception when data_exception then continue;
    end;
  end loop;
  delete from public.loam_alerts where endpoint=p_endpoint
    and not ((idea_id||'/'||extract(epoch from due_at)::text)=any(keep));
end $$;

-- Bootstrap only inside Vault. The Edge Function initializes the VAPID pair on its first authenticated call.
do $$
begin
  if not exists (select 1 from vault.secrets where name='loam_reminder_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'loam_reminder_secret');
  end if;
end $$;
create function public.loam_push_config(candidate jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pair jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
  if candidate is not null then perform pg_advisory_xact_lock(1900219); end if;
  select decrypted_secret::jsonb into pair from vault.decrypted_secrets where name='loam_vapid_pair';
  if pair is null and candidate is not null then
    perform vault.create_secret(candidate::text,'loam_vapid_pair');
    pair := candidate;
  end if;
  return jsonb_build_object('pair',pair,'secret',(select decrypted_secret from vault.decrypted_secrets where name='loam_reminder_secret'));
end $$;
revoke all on function public.loam_push_config(jsonb) from public,anon,authenticated;
grant execute on function public.loam_push_config(jsonb) to service_role;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('loam-post-reminders','* * * * *',$job$
  select net.http_post(
    url := 'https://cusstwxaugsfixmrwcve.supabase.co/functions/v1/post-reminders',
    headers := jsonb_build_object('Content-Type','application/json','x-reminder-secret',s.decrypted_secret),
    body := '{}'::jsonb, timeout_milliseconds := 25000
  )
  from vault.decrypted_secrets s
  where s.name='loam_reminder_secret' and exists (
    select 1 from public.loam_alerts
    where not sent and attempts<5 and next_try<=now() and send_at>now()-interval '30 minutes'
  )
$job$);
select cron.schedule('loam-clean-reminders','17 3 * * *',$job$
  delete from public.loam_alerts where send_at < now()-interval '1 day'
$job$);

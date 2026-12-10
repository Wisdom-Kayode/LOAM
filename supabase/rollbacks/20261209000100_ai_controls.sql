drop function public.loam_finish_ai(uuid,uuid,integer,integer,bigint);
drop function public.loam_reserve_ai(uuid,uuid,text,text,bigint,bigint);
drop trigger loam_create_profile on auth.users;
drop function public.loam_create_profile();
drop table public.ai_request_log, public.ai_global_daily, public.ai_usage_daily, public.plan_limits, public.profiles;

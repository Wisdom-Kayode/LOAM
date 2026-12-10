create table public.account_deletion_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempted_at timestamptz not null
);
alter table public.account_deletion_attempts enable row level security;
alter table public.account_deletion_attempts force row level security;
revoke all on public.account_deletion_attempts from public, anon, authenticated;

create function public.loam_limit_account_deletion(p_user uuid)
returns boolean language sql security definer set search_path = '' as $$
  with attempt as (
    insert into public.account_deletion_attempts as attempts values (p_user, now())
    on conflict (user_id) do update set attempted_at = excluded.attempted_at
    where attempts.attempted_at <= now() - interval '60 seconds'
    returning user_id
  )
  select exists (select 1 from attempt);
$$;
revoke all on function public.loam_limit_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.loam_limit_account_deletion(uuid) to service_role;

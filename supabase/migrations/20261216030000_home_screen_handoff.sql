create table public.loam_home_screen_handoffs (
  token_hash text primary key,
  session_id uuid not null unique references auth.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null
);

alter table public.loam_home_screen_handoffs enable row level security;
revoke all on public.loam_home_screen_handoffs from public, anon, authenticated;
grant select, insert, update, delete on public.loam_home_screen_handoffs to service_role;

create function public.loam_consume_home_screen_handoff(p_token_hash text)
returns uuid
language sql security definer set search_path = ''
as $$
  delete from public.loam_home_screen_handoffs h
  using auth.sessions s
  where h.token_hash = p_token_hash
    and s.id = h.session_id and s.user_id = h.user_id
    and (s.not_after is null or s.not_after > now())
    and h.expires_at > now()
  returning h.user_id;
$$;

revoke all on function public.loam_consume_home_screen_handoff(text) from public, anon, authenticated;
grant execute on function public.loam_consume_home_screen_handoff(text) to service_role;

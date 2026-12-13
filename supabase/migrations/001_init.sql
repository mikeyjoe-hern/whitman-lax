-- Whitman LAX practice plan: schema and access rules.
-- Run once in Supabase → SQL Editor.
--
-- Model: one shared plan document (days, depth chart, drill library) stored as JSON.
-- Only signed-in users whose email is in public.coaches can read it, and writes go
-- through save_plan(), which refuses a save based on an outdated copy so one coach
-- can't silently overwrite another's changes.

create table public.coaches (
  email text primary key check (email = lower(email))
);

create table public.team_state (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null,
  version    int not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.coaches    enable row level security;
alter table public.team_state enable row level security;

-- Nobody signed out gets anything, even if a policy is added by mistake later.
revoke all on public.coaches, public.team_state from anon;
-- Signed-in users may only read; all writes go through save_plan().
revoke insert, update, delete, truncate on public.coaches, public.team_state from authenticated;
-- Newer projects don't grant this by default; RLS policies below still limit rows to coaches.
grant select on public.coaches, public.team_state to authenticated;

create function public.is_coach()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.coaches
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create policy "coaches read the plan"
  on public.team_state for select
  to authenticated
  using (public.is_coach());

create policy "coaches see their own allowlist row"
  on public.coaches for select
  to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

create function public.save_plan(expected_version int, new_data jsonb)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  new_version int;
begin
  if not public.is_coach() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if jsonb_typeof(new_data) <> 'object' or not (new_data ? 'days' and new_data ? 'depthData') then
    raise exception 'invalid plan data' using errcode = '22023';
  end if;

  update public.team_state
     set data       = new_data,
         version    = version + 1,
         updated_at = now(),
         updated_by = auth.jwt() ->> 'email'
   where id = 1 and version = expected_version
  returning version into new_version;

  if new_version is null then
    raise exception 'conflict: plan was changed by someone else' using errcode = '40001';
  end if;

  return new_version;
end;
$$;

revoke all on function public.is_coach()               from public, anon;
revoke all on function public.save_plan(int, jsonb)    from public, anon;
grant execute on function public.is_coach()            to authenticated;
grant execute on function public.save_plan(int, jsonb) to authenticated;

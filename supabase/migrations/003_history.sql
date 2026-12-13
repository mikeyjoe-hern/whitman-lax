-- Version history for the practice plan.
-- Run once in Supabase → SQL Editor, after 001 and 002.
--
-- Each save replaces the plan, so this keeps earlier copies: before a save, the
-- copy being replaced is stored here. Autosave saves often, so a copy is kept at
-- most every 10 minutes per coach (plus whenever a different coach saves). The
-- newest 200 copies are kept, which covers weeks of normal use.

create table public.team_state_history (
  id        bigint generated always as identity primary key,
  version   int not null,
  data      jsonb not null,
  saved_at  timestamptz not null,
  saved_by  text
);

alter table public.team_state_history enable row level security;

revoke all on public.team_state_history from anon;
revoke insert, update, delete, truncate on public.team_state_history from authenticated;
grant select on public.team_state_history to authenticated;

create policy "coaches read history"
  on public.team_state_history for select
  to authenticated
  using (public.is_coach());

create function public.keep_plan_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  latest record;
begin
  select saved_at, saved_by into latest
    from public.team_state_history
   order by id desc
   limit 1;

  if latest is null
     or latest.saved_by is distinct from old.updated_by
     or old.updated_at >= latest.saved_at + interval '10 minutes' then
    insert into public.team_state_history (version, data, saved_at, saved_by)
    values (old.version, old.data, old.updated_at, old.updated_by);

    delete from public.team_state_history
     where id <= (select id from public.team_state_history order by id desc offset 200 limit 1);
  end if;

  return new;
end;
$$;

revoke all on function public.keep_plan_history() from public, anon, authenticated;

create trigger keep_plan_history
  before update on public.team_state
  for each row
  when (old.data is distinct from new.data)
  execute function public.keep_plan_history();

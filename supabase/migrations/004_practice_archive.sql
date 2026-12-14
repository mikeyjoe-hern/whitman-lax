-- Past practices: every dated day the plan has held, kept after the slot moves on.
-- Run once in Supabase → SQL Editor, after 001–003.
--
-- The plan has three day slots that get reused week to week. Whenever the plan is
-- saved, each slot that has a date and at least one drill is copied here, keyed by
-- (date, slot). When a slot later moves to a new date, the old practice stays here,
-- so coaches can look back at it or copy it into a current day.

create table public.practice_archive (
  practice_date date not null,
  slot          int  not null,
  data          jsonb not null,
  saved_at      timestamptz not null default now(),
  saved_by      text,
  primary key (practice_date, slot)
);

alter table public.practice_archive enable row level security;

revoke all on public.practice_archive from anon;
revoke insert, update, delete, truncate on public.practice_archive from authenticated;
grant select on public.practice_archive to authenticated;

create policy "coaches read past practices"
  on public.practice_archive for select
  to authenticated
  using (public.is_coach());

create function public.archive_practices()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  d jsonb;
  i int;
begin
  for d, i in
    select value, (ordinality - 1)::int from jsonb_array_elements(coalesce(new.data -> 'days', '[]'::jsonb)) with ordinality
  loop
    if coalesce(d ->> 'dateValue', '') ~ '^\d{4}-\d{2}-\d{2}$'
       and jsonb_typeof(d -> 'drills') = 'array'
       and jsonb_array_length(d -> 'drills') > 0 then
      insert into public.practice_archive (practice_date, slot, data, saved_at, saved_by)
      values ((d ->> 'dateValue')::date, i, d, new.updated_at, new.updated_by)
      on conflict (practice_date, slot) do update
        set data = excluded.data, saved_at = excluded.saved_at, saved_by = excluded.saved_by
        where public.practice_archive.data is distinct from excluded.data;
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.archive_practices() from public, anon, authenticated;

create trigger archive_practices
  after insert or update on public.team_state
  for each row
  execute function public.archive_practices();

-- Keep the practices already in the plan, and any found in version history.
-- (Dates are checked before they're converted, so a blank date is skipped, not an error.)
insert into public.practice_archive (practice_date, slot, data, saved_at, saved_by)
select distinct on (date_text, slot) date_text::date, slot, data, saved_at, saved_by
from (
  select d.value ->> 'dateValue' as date_text, (d.ordinality - 1)::int as slot, d.value as data,
         s.updated_at as saved_at, s.updated_by as saved_by, 1 as rank
    from public.team_state s, jsonb_array_elements(s.data -> 'days') with ordinality d
  union all
  select d.value ->> 'dateValue', (d.ordinality - 1)::int, d.value, h.saved_at, h.saved_by, 2
    from public.team_state_history h, jsonb_array_elements(h.data -> 'days') with ordinality d
) all_days
where coalesce(date_text, '') ~ '^\d{4}-\d{2}-\d{2}$'
  and jsonb_typeof(data -> 'drills') = 'array'
  and jsonb_array_length(data -> 'drills') > 0
order by date_text, slot, rank, saved_at desc
on conflict do nothing;

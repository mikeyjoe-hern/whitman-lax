-- Season calendar. Run once in Supabase → SQL Editor, after 001–005, BEFORE merging
-- the pull request that adds it.
--
-- The plan now holds the whole season: `days` is an object keyed by date
-- ("2027-03-01": {...}) instead of one Monday–Sunday week, plus a `season` with its
-- first and last day. Coaches move between weeks on their own; nothing "starts next week".

-- 1. Past practices keep working with days stored by date. The old week shape (an
--    array, Monday first) is still understood until every open page has the new version.
create or replace function public.archive_practices()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  k    text;
  d    jsonb;
  dt   date;
  keep boolean;
begin
  for k, d in
    select e.key, e.value
      from jsonb_each(case when jsonb_typeof(new.data -> 'days') = 'object' then new.data -> 'days' else '{}'::jsonb end) e
    union all
    select a.value ->> 'dateValue', a.value
      from jsonb_array_elements(case when jsonb_typeof(new.data -> 'days') = 'array' then new.data -> 'days' else '[]'::jsonb end) a
  loop
    continue when coalesce(k, '') !~ '^\d{4}-\d{2}-\d{2}$';
    dt := k::date;
    keep := d ->> 'kind' = 'game'
            or (coalesce(d ->> 'kind', 'practice') = 'practice'
                and jsonb_typeof(d -> 'drills') = 'array'
                and jsonb_array_length(d -> 'drills') > 0);
    -- One entry per date: slot is the weekday (0 = Monday), as in the week plan.
    if keep then
      insert into public.practice_archive (practice_date, slot, data, saved_at, saved_by)
      values (dt, extract(isodow from dt)::int - 1, d, new.updated_at, new.updated_by)
      on conflict (practice_date, slot) do update
        set data = excluded.data, saved_at = excluded.saved_at, saved_by = excluded.saved_by
        where public.practice_archive.data is distinct from excluded.data;
    else
      delete from public.practice_archive where practice_date = dt and slot = extract(isodow from dt)::int - 1;
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.archive_practices() from public, anon, authenticated;

-- 2. Refuse a save from a page still running an older version, so an open old tab
--    can't replace the season with a single week (or the week with three days).
create or replace function public.keep_plan_shape()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.data ? 'season' and not (new.data ? 'season') then
    raise exception 'This page is out of date. Reload to get the season calendar.';
  end if;
  if old.data ? 'weekStart' and not (new.data ? 'weekStart' or new.data ? 'season') then
    raise exception 'This page is out of date. Reload to get the new week view.';
  end if;
  return new;
end;
$$;

revoke all on function public.keep_plan_shape() from public, anon, authenticated;

drop trigger if exists keep_week_shape on public.team_state;
drop function if exists public.keep_week_shape();

drop trigger if exists keep_plan_shape on public.team_state;
create trigger keep_plan_shape
  before update on public.team_state
  for each row
  execute function public.keep_plan_shape();

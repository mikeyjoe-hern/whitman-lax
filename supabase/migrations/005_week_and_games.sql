-- Full week and game days. Run once in Supabase → SQL Editor, after 001–004.
--
-- The plan now holds Monday–Sunday (slot 0 = Monday … 6 = Sunday), and each day is a
-- practice, a game or an off day. Past practices keeps practices and games, so the
-- season record still counts last week's scores after the plan moves on.

-- 1. Keep practices that have drills and every game; forget a day that was changed
--    to an off day (or emptied), so a cancelled game isn't counted in the record.
create or replace function public.archive_practices()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  d jsonb;
  i int;
  keep boolean;
begin
  for d, i in
    select value, (ordinality - 1)::int from jsonb_array_elements(coalesce(new.data -> 'days', '[]'::jsonb)) with ordinality
  loop
    continue when coalesce(d ->> 'dateValue', '') !~ '^\d{4}-\d{2}-\d{2}$';
    keep := d ->> 'kind' = 'game'
            or (coalesce(d ->> 'kind', 'practice') = 'practice'
                and jsonb_typeof(d -> 'drills') = 'array'
                and jsonb_array_length(d -> 'drills') > 0);
    if keep then
      insert into public.practice_archive (practice_date, slot, data, saved_at, saved_by)
      values ((d ->> 'dateValue')::date, i, d, new.updated_at, new.updated_by)
      on conflict (practice_date, slot) do update
        set data = excluded.data, saved_at = excluded.saved_at, saved_by = excluded.saved_by
        where public.practice_archive.data is distinct from excluded.data;
    else
      delete from public.practice_archive where practice_date = (d ->> 'dateValue')::date and slot = i;
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.archive_practices() from public, anon, authenticated;

-- 2. Once the plan is a week, refuse a save from a page still running the old
--    three-day version, so an open old tab can't cut the week back to three days.
create or replace function public.keep_week_shape()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.data ? 'weekStart' and not (new.data ? 'weekStart') then
    raise exception 'This page is out of date. Reload to get the new week view.';
  end if;
  return new;
end;
$$;

revoke all on function public.keep_week_shape() from public, anon, authenticated;

drop trigger if exists keep_week_shape on public.team_state;
create trigger keep_week_shape
  before update on public.team_state
  for each row
  execute function public.keep_week_shape();

-- 3. Coaches can delete old entries from Past practices (one at a time, from the app).
--    Version history is not affected. A day still in the week on screen comes back on
--    the next save, so the app only offers delete for days outside the current week.
grant delete on public.practice_archive to authenticated;

drop policy if exists "coaches delete past practices" on public.practice_archive;
create policy "coaches delete past practices"
  on public.practice_archive for delete
  to authenticated
  using (public.is_coach());

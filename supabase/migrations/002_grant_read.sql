-- Newer Supabase projects don't grant table access to signed-in users by default,
-- so the read policies in 001 never got a chance to run. Allow signed-in users to
-- read; the row-level security policies still limit it to listed coaches.
grant select on public.team_state, public.coaches to authenticated;

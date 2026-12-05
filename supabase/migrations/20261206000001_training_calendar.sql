-- App tier: the squad's training and match calendar, and an athlete's own.
--
-- Theo and Sofia, 3 December: "add calendars for each training session and
-- match day with times, so we can remind or support them with the meal
-- suggestions according to their performance times."
--
-- One table, two kinds of row:
--
--   * a SQUAD event (team_id set): the coach puts it on for the whole team.
--     Every athlete on the team sees it; only that team's coach writes it.
--   * an athlete's OWN event (participant_id set): an extra session the squad
--     calendar does not know about -- school PE, a club session. Only that
--     athlete sees it or writes it. Not their coach: it is the athlete's own
--     diary, and the coach already has the squad's.
--
-- Times are a local wall clock -- a date, a start and an optional end -- the
-- way training_sessions holds them (`lib/session.ts`): Jakarta is UTC+7 with
-- no daylight saving, and a phone schedules its reminders in its own time.
-- No end time is "not said", never "no end": the recovery suggestion after a
-- session is shown without a clock time rather than at a guessed one.
--
-- Nothing here is research data. The tracker's day type stays the athlete's
-- own answer on Today; the calendar never writes daily_logs, training_sessions
-- or anything the CSV export reads.

create or replace function private.coaches_team(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members tm
    where tm.team_id = p_team and tm.user_id = (select auth.uid()) and tm.role = 'coach'
  );
$$;

create or replace function private.current_team_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select pp.team_id from public.participant_profiles pp
  where pp.user_id = (select auth.uid()) limit 1;
$$;

revoke all on function private.coaches_team(uuid) from public, anon;
revoke all on function private.current_team_id() from public, anon;
grant execute on function private.coaches_team(uuid) to authenticated;
grant execute on function private.current_team_id() to authenticated;

create table if not exists public.calendar_events (
  id              uuid primary key default gen_random_uuid(),
  team_id         uuid references public.teams (id) on delete cascade,
  participant_id  uuid references public.participants (id) on delete cascade,
  kind            text not null check (kind in ('training', 'match')),
  event_date      date not null,
  starts_at       time not null,
  ends_at         time,
  -- "vs Persija U16", "Gym", "School PE". Optional, and never required to
  -- make sense of the row.
  title           text check (title is null or char_length(btrim(title)) between 1 and 80),
  -- Rows added together as "every week for N weeks" share one, so they can be
  -- removed together. Null for a one-off.
  series_id       uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint calendar_events_one_owner check ((team_id is null) <> (participant_id is null)),
  constraint calendar_events_ends_after_start check (ends_at is null or ends_at > starts_at)
);

comment on table public.calendar_events is
  'App tier. Training sessions and matches with times: a squad event (team_id, written by the team''s coach, read by its athletes) or an athlete''s own (participant_id, theirs alone). Local wall-clock times. Never exported.';

create index if not exists calendar_events_team_date on public.calendar_events (team_id, event_date)
  where team_id is not null;
create index if not exists calendar_events_participant_date on public.calendar_events (participant_id, event_date)
  where participant_id is not null;
create index if not exists calendar_events_series on public.calendar_events (series_id)
  where series_id is not null;

drop trigger if exists calendar_events_touch on public.calendar_events;
create trigger calendar_events_touch before update on public.calendar_events
  for each row execute function public.touch_updated_at();

alter table public.calendar_events enable row level security;

revoke all on public.calendar_events from anon;

drop policy if exists "read squad and own events" on public.calendar_events;
create policy "read squad and own events" on public.calendar_events
  for select to authenticated using (
    (team_id is not null and (team_id = private.current_team_id() or private.coaches_team(team_id)))
    or (participant_id is not null and participant_id = private.current_participant_id())
  );

-- A coach writes their own team's events; an athlete writes their own and
-- nothing else. Neither can move a row to someone else's calendar: the check
-- applies to the row as it will be after the write.
drop policy if exists "coach writes squad events" on public.calendar_events;
create policy "coach writes squad events" on public.calendar_events
  for all to authenticated
  using (team_id is not null and private.coaches_team(team_id))
  with check (team_id is not null and participant_id is null and private.coaches_team(team_id));

drop policy if exists "athlete writes own events" on public.calendar_events;
create policy "athlete writes own events" on public.calendar_events
  for all to authenticated
  using (participant_id is not null and participant_id = private.current_participant_id())
  with check (
    participant_id is not null and team_id is null
    and participant_id = private.current_participant_id()
  );

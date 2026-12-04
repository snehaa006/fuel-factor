-- App tier: the rocket race. How much fuel each athlete on the caller's squad
-- has put in their rocket.
--
-- Theo, 3 December 2026: "Can you please add a rocket animation. Every time
-- you complete a week or reflection or goal you add fuel to the rocket,
-- making it blast higher. That can be the way of seeing who is the best."
--
-- So fuel is three things an athlete finishes, one load each:
--
--   weeks       a week's Sunday check-in handed in (`weekly_logs`), up to 4
--   goals       a week's challenge marked done (`challenge_completions`),
--               counted once per challenge however many days were ticked --
--               the rule the Challenger badges already use -- up to 4
--   reflection  the end-of-programme reflection (`programme_reflections`), 1
--
-- Nine loads in all. Every one is something done, never something eaten: no
-- food, no figure from a log, no body measurement goes into a rocket's height,
-- because the athletes are minors and the board ranks them against each
-- other. What a teammate sees is a first name and three counts.
--
-- **Like `team_leaderboard`, it is security definer**, because an athlete
-- cannot read a teammate's rows and should not; the counts are computed here
-- and nothing else leaves. Unlike it, an athlete whose parent or guardian has
-- withdrawn consent is left out (`private.consent_withdrawn`, migration
-- 20261204000001): their squad stops seeing their rocket when their coach
-- stops seeing their data.

create function public.team_fuel(p_today date default current_date)
returns table (
  participant_code text,
  name             text,
  weeks            integer,
  goals            integer,
  reflected        boolean,
  is_me            boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select private.current_participant_id() as participant_id
  ),
  -- The caller's own team. A device that has claimed nobody gets no rows.
  my_team as (
    select pp.team_id
    from public.participant_profiles pp, me
    where pp.participant_id = me.participant_id
      and pp.team_id is not null
  ),
  squad as (
    select p.id, p.participant_code, p.name
    from public.participant_profiles pp
    join my_team mt on mt.team_id = pp.team_id
    join public.participants p on p.id = pp.participant_id
    where not private.consent_withdrawn(p.id)
  )
  select
    s.participant_code,
    s.name,
    (select count(distinct wl.week)::integer
       from public.weekly_logs wl
      where wl.participant_id = s.id),
    -- A challenge ticked "after" the caller's today does not count yet, so
    -- the time machine and a Jakarta date both read the same board.
    (select count(distinct cc.challenge_id)::integer
       from public.challenge_completions cc
      where cc.participant_id = s.id
        and cc.completed_on <= coalesce(p_today, current_date)),
    exists (select 1 from public.programme_reflections pr where pr.participant_id = s.id),
    s.id = (select participant_id from me)
  from squad s
  order by s.name;
$$;

comment on function public.team_fuel(date) is
  'The rocket race: per squad athlete, a first name and three counts of things finished (weekly check-ins, weekly challenges, the reflection). Never a food or body figure, because the athletes are minors. Leaves out athletes whose guardian consent is withdrawn. App tier; never exported.';

revoke all on function public.team_fuel(date) from public, anon;
grant execute on function public.team_fuel(date) to authenticated;

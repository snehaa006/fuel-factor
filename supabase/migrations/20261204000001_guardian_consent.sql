-- App tier: a parent or guardian's consent, given in the app.
--
-- Indonesia's Personal Data Protection Law (UU No. 27 Tahun 2022, "UU PDP")
-- treats health data -- which includes what a child eats, drinks and how
-- they feel -- as specific (sensitive) personal data, and children's data is
-- processed only with the consent of a parent or guardian. Every athlete in
-- the pilot is under 18. Until now the app's only gate was a box the
-- *athlete* ticked ("my parent or guardian has agreed to this"), recorded as
-- `participant_profiles.consent_ack_at`, and the real consent lived on a paper
-- form the research team holds. Asked for on 4 December 2026:
--
--   * built into onboarding, not only a paper form;
--   * saying what is collected, where it is stored and for how long;
--   * signed by the parent or guardian, not the athlete.
--
-- So this table holds one row per consent a parent or guardian gives on the
-- athlete's phone: who they are, how they relate to the athlete, how to reach
-- them, the name they typed as their signature, the exact notice they were
-- shown (its version, language and full text), which statements they agreed
-- to, and when. A withdrawal is a timestamp on the row, never a delete, so
-- the record that consent was given -- and later withdrawn -- survives.
--
-- It is app tier and never exported: `participants.consent_signed` still
-- mirrors the tracker's paper-form column and nothing here writes it.
--
-- **Enforced in the database, not only on the screen.** An account cannot be
-- linked to an athlete -- by `claim_participant` or `join_team`, the only two
-- ways a phone becomes an athlete -- unless a parent or guardian's consent is
-- on record for that account. The trigger at the bottom does it, so neither
-- function had to be rewritten and an older copy of the app that skips the
-- new screen is refused rather than let through.

create table public.guardian_consents (
  id                uuid primary key default gen_random_uuid(),
  -- The account it was given on. Kept if the account goes, so the record
  -- that consent was given does not vanish with a login.
  user_id           uuid references auth.users (id) on delete set null,
  -- The athlete it covers. Null until the account is linked to one: a new
  -- athlete's parent signs before the questionnaire that creates the row.
  participant_id    uuid references public.participants (id) on delete cascade,
  athlete_name      text not null check (length(trim(athlete_name)) between 1 and 120),
  guardian_name     text not null check (length(trim(guardian_name)) between 2 and 120),
  relationship      text not null check (relationship in ('mother', 'father', 'guardian')),
  -- A phone number or an email, so the programme can confirm it really was
  -- them and so they can be reached about the data.
  guardian_contact  text not null check (length(trim(guardian_contact)) between 5 and 120),
  -- The guardian's full name, typed again as their signature.
  signature         text not null,
  notice_version    text not null,
  language          text not null check (language in ('en', 'id')),
  -- What they read, word for word, so the record does not depend on finding
  -- the right version of the app later.
  notice_text       text not null,
  -- The statements they ticked, by code. All four are required to sign.
  agreed            text[] not null,
  signed_at         timestamptz not null default now(),
  withdrawn_at      timestamptz,
  -- Set when the same account signs again (a newer notice), so only one
  -- consent is ever the live one.
  superseded_at     timestamptz,
  constraint guardian_consents_signature_matches
    check (lower(regexp_replace(trim(signature), '\s+', ' ', 'g'))
         = lower(regexp_replace(trim(guardian_name), '\s+', ' ', 'g')))
);

comment on table public.guardian_consents is
  'App tier, never exported. A parent or guardian''s consent given in the app (UU PDP 2022). Withdrawal is a timestamp, never a delete.';

-- One live consent per account.
create unique index guardian_consents_one_live_per_user
  on public.guardian_consents (user_id)
  where withdrawn_at is null and superseded_at is null;

create index guardian_consents_participant on public.guardian_consents (participant_id);

alter table public.guardian_consents enable row level security;

/**
 * Is this athlete on a squad the caller coaches -- whatever their consent?
 *
 * The body `private.coaches_participant` had until now. That function now
 * also answers "no" once consent is withdrawn (below), and the consent rows
 * themselves are the one thing a coach must still see then: it is how the
 * dashboard says the athlete withdrew rather than letting them vanish.
 */
create function private.on_my_squad(p_participant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.participant_profiles pp
    join public.team_members tm on tm.team_id = pp.team_id
    where pp.participant_id = p_participant
      and tm.user_id = (select auth.uid()) and tm.role = 'coach'
  );
$$;

/**
 * Has this athlete's consent been withdrawn, with nothing signed since?
 *
 * An athlete with no consent row at all is not "withdrawn": they joined
 * before the in-app consent existed, under the paper form, and the app asks
 * their parent to sign the next time they open it.
 */
create function private.consent_withdrawn(p_participant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
           select 1 from public.guardian_consents gc
           where gc.participant_id = p_participant
             and gc.withdrawn_at is not null and gc.superseded_at is null
         )
     and not exists (
           select 1 from public.guardian_consents gc
           where gc.participant_id = p_participant
             and gc.withdrawn_at is null and gc.superseded_at is null
         );
$$;

/**
 * A coach stops seeing an athlete the moment consent is withdrawn.
 *
 * Every coach read policy -- participants, daily logs, log items, recalls,
 * assessments, weekly logs, quiz results, the export -- goes through
 * `can_see_participant` and so through this, so one change withdraws the
 * coach's access everywhere at once, in the database rather than in each
 * screen. The athlete's own access is untouched: it is their data.
 */
create or replace function private.coaches_participant(p_participant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.on_my_squad(p_participant)
     and not private.consent_withdrawn(p_participant);
$$;

revoke all on function private.on_my_squad(uuid) from public, anon;
revoke all on function private.consent_withdrawn(uuid) from public, anon;
grant execute on function private.on_my_squad(uuid) to authenticated;
grant execute on function private.consent_withdrawn(uuid) to authenticated;

-- The athlete's own account reads its own; a coach reads their squad's, so
-- the dashboard can say whose consent is missing or withdrawn and the
-- programme can confirm it with the parent. Nobody writes from a phone except
-- through the two functions below.
create policy "read own or coached guardian consent" on public.guardian_consents
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (participant_id is not null and private.on_my_squad(participant_id))
  );

revoke insert, update, delete on public.guardian_consents from anon, authenticated;
revoke select on public.guardian_consents from anon;

/**
 * Record a parent or guardian's consent for the athlete on this account.
 *
 * The four statements are required, each by code, because a consent that
 * leaves one out is not the consent the notice asks for:
 *
 *   is_guardian   I am the parent or legal guardian, and the athlete is under 18
 *   collection    collecting, storing and using the data described, health data included
 *   cross_border  storing it in Singapore, outside Indonesia
 *   education     the app is a nutrition education tool, not a clinical service
 *
 * Signing again (a newer notice) supersedes the live one rather than adding a
 * second. A coach account is refused: a coach is not an athlete and nobody
 * consents on their behalf here.
 */
create function public.record_guardian_consent(
  p_athlete_name     text,
  p_guardian_name    text,
  p_relationship     text,
  p_guardian_contact text,
  p_signature        text,
  p_notice_version   text,
  p_notice_text      text,
  p_language         text,
  p_agreed           text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id   uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  if exists (
    select 1 from public.team_members tm
    where tm.user_id = v_user and tm.role = 'coach'
  ) then
    raise exception 'this account is signed in as a coach' using errcode = '42501';
  end if;

  if p_agreed is null
     or not (p_agreed @> array['is_guardian', 'collection', 'cross_border', 'education']) then
    raise exception 'every statement has to be agreed to before signing' using errcode = '22023';
  end if;

  if lower(regexp_replace(trim(coalesce(p_signature, '')), '\s+', ' ', 'g'))
     <> lower(regexp_replace(trim(coalesce(p_guardian_name, '')), '\s+', ' ', 'g')) then
    raise exception 'the signature has to be the parent or guardian''s full name' using errcode = '22023';
  end if;

  if coalesce(trim(p_notice_text), '') = '' or coalesce(trim(p_notice_version), '') = '' then
    raise exception 'the notice that was shown is missing' using errcode = '22023';
  end if;

  update public.guardian_consents
     set superseded_at = now()
   where user_id = v_user and withdrawn_at is null and superseded_at is null;

  insert into public.guardian_consents (
    user_id, participant_id, athlete_name, guardian_name, relationship,
    guardian_contact, signature, notice_version, language, notice_text, agreed
  )
  values (
    v_user, private.current_participant_id(), trim(p_athlete_name), trim(p_guardian_name),
    p_relationship, trim(p_guardian_contact), trim(p_signature), p_notice_version,
    p_language, p_notice_text, p_agreed
  )
  returning id into v_id;

  return v_id;
end;
$$;

/**
 * Withdraw the live consent on this account.
 *
 * The row is kept with the time it was withdrawn. From then the app collects
 * nothing for this athlete and their coach no longer sees their data; asking
 * for what is already held to be deleted is a request to the programme team,
 * which the notice says.
 */
create function public.withdraw_guardian_consent()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  update public.guardian_consents
     set withdrawn_at = now()
   where user_id = v_user and withdrawn_at is null and superseded_at is null;

  if not found then
    raise exception 'there is no consent to withdraw' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.record_guardian_consent(text, text, text, text, text, text, text, text, text[]) from public, anon;
revoke all on function public.withdraw_guardian_consent() from public, anon;
grant execute on function public.record_guardian_consent(text, text, text, text, text, text, text, text, text[]) to authenticated;
grant execute on function public.withdraw_guardian_consent() to authenticated;

/**
 * No account becomes an athlete without a parent or guardian's consent.
 *
 * Runs whenever `participant_profiles.user_id` is set -- which is what
 * `claim_participant` and `join_team` do and nothing else from a phone can,
 * since that column has no write policy. It also attaches the consent to the
 * athlete it now covers.
 *
 * Only a signed-in person's own action is checked. The research team working
 * in the SQL editor has no `auth.uid()`, and linking rows by hand there is
 * theirs to do under the paper form.
 */
create function private.require_guardian_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id then
    return new;
  end if;
  if (select auth.uid()) is null then
    return new;
  end if;

  if not exists (
    select 1 from public.guardian_consents gc
    where gc.user_id = new.user_id
      and gc.withdrawn_at is null
      and gc.superseded_at is null
  ) then
    raise exception 'a parent or guardian has to give consent in the app first'
      using errcode = '42501';
  end if;

  update public.guardian_consents
     set participant_id = new.participant_id
   where user_id = new.user_id
     and withdrawn_at is null
     and superseded_at is null;

  return new;
end;
$$;

revoke all on function private.require_guardian_consent() from public, anon, authenticated;

create trigger require_guardian_consent
  before insert or update of user_id on public.participant_profiles
  for each row execute function private.require_guardian_consent();

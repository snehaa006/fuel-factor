import type { Strings } from '@/i18n/en';

import { claimedParticipantId } from './auth';
import { asError, messageOf } from './errors';
import type { Language } from './preferences';
import { supabase } from './supabase';

/**
 * A parent or guardian's consent, given in the app.
 *
 * Asked for on 4 December 2026, for Indonesia's Personal Data Protection Law
 * (UU No. 27 Tahun 2022): every athlete in the pilot is under 18, what they
 * eat, drink and how they feel is health data, and processing a child's data
 * needs a parent or guardian's consent. The consent has to be in the app's
 * onboarding rather than only on paper, has to say what is collected, where
 * it is stored and for how long, and has to be signed by the parent or
 * guardian rather than the athlete.
 *
 * Before this the gate was one box the *athlete* ticked ("my parent or
 * guardian has agreed"), which is a 14 year old reporting on somebody else's
 * decision. Now the phone is handed over, the parent reads the notice, ticks
 * four statements, gives their name, relationship and a way to reach them,
 * and types their name again as a signature. The exact notice they saw is
 * stored with it (`guardian_consents.notice_text`).
 *
 * The database refuses to link an account to an athlete without a live
 * consent (`private.require_guardian_consent`), so this is enforced there
 * and not only on the screen.
 *
 * **The words are in the dictionaries**, under `guardian`, so a parent reads
 * the notice in the language they chose. Neither language has been reviewed
 * by a lawyer; the Bahasa has not been read by a native speaker. Changing the
 * notice means changing `NOTICE_VERSION` with it.
 */

/** Bump whenever the notice's words change, so a stored consent says which words it agreed to. */
export const NOTICE_VERSION = '2026-12-04';

/** The four statements, by the code the database checks for. All are required. */
export const STATEMENTS = ['is_guardian', 'collection', 'cross_border', 'education'] as const;
export type Statement = (typeof STATEMENTS)[number];

export const RELATIONSHIPS = ['mother', 'father', 'guardian'] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

/** What a parent or guardian fills in on the signing step. */
export type ConsentDraft = {
  athleteName: string;
  guardianName: string;
  relationship: Relationship | null;
  guardianContact: string;
  signature: string;
  agreed: Statement[];
};

export const EMPTY_DRAFT: ConsentDraft = {
  athleteName: '',
  guardianName: '',
  relationship: null,
  guardianContact: '',
  signature: '',
  agreed: [],
};

/** Collapses spaces and case, the same way the database compares the two. */
export function sameName(a: string, b: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  return norm(a) !== '' && norm(a) === norm(b);
}

export type DraftProblem =
  | 'athlete-name'
  | 'guardian-name'
  | 'relationship'
  | 'contact'
  | 'statements'
  | 'signature';

/**
 * Everything that stops the signing, in the order the form asks it.
 *
 * The same rules as the database's, so a parent is told on the screen rather
 * than by a refusal from the server -- and the database still checks.
 */
export function draftProblems(draft: ConsentDraft): DraftProblem[] {
  const problems: DraftProblem[] = [];
  if (draft.athleteName.trim().length < 1) problems.push('athlete-name');
  if (draft.guardianName.trim().length < 2) problems.push('guardian-name');
  if (draft.relationship === null) problems.push('relationship');
  if (draft.guardianContact.trim().length < 5) problems.push('contact');
  if (!STATEMENTS.every((s) => draft.agreed.includes(s))) problems.push('statements');
  if (!sameName(draft.signature, draft.guardianName)) problems.push('signature');
  return problems;
}

/**
 * The notice as one block of text, exactly as it is shown.
 *
 * This is what is stored with the consent, so it is built from the same
 * dictionary entries the screen draws and not from a second copy.
 */
export function noticeText(t: Strings, athleteName: string): string {
  const name = athleteName.trim() === '' ? t.guardian.yourChild : athleteName.trim();
  const sections = t.guardian.sections
    .map((section) =>
      [section.heading, ...section.body, ...(section.bullets ?? []).map((b) => `• ${b}`)].join('\n')
    )
    .join('\n\n');
  const statements = STATEMENTS.map((s) => `[x] ${t.guardian.statements[s](name)}`).join('\n');
  return `${t.guardian.noticeTitle}\n${NOTICE_VERSION}\n\n${sections}\n\n${statements}`;
}

export class GuardianConsentError extends Error {}

/** Record the consent. The database checks every rule here again. */
export async function recordGuardianConsent(
  draft: ConsentDraft,
  t: Strings,
  language: Language
): Promise<string> {
  if (draftProblems(draft).length > 0 || draft.relationship === null) {
    throw new GuardianConsentError(t.guardian.incomplete);
  }
  const { data, error } = await supabase.rpc('record_guardian_consent', {
    p_athlete_name: draft.athleteName.trim(),
    p_guardian_name: draft.guardianName.trim(),
    p_relationship: draft.relationship,
    p_guardian_contact: draft.guardianContact.trim(),
    p_signature: draft.signature.trim(),
    p_notice_version: NOTICE_VERSION,
    p_notice_text: noticeText(t, draft.athleteName),
    p_language: language,
    p_agreed: [...draft.agreed],
  });
  if (error) throw new GuardianConsentError(messageOf(error));
  invalidateGuardianStatus();
  return data as string;
}

export async function withdrawGuardianConsent(): Promise<void> {
  const { error } = await supabase.rpc('withdraw_guardian_consent', {});
  if (error) throw new GuardianConsentError(messageOf(error));
  invalidateGuardianStatus();
}

export type ConsentRecord = {
  participantId: string | null;
  athleteName: string;
  guardianName: string;
  relationship: Relationship;
  guardianContact: string;
  signedAt: string;
  withdrawnAt: string | null;
  supersededAt: string | null;
};

type Row = {
  participant_id: string | null;
  athlete_name: string;
  guardian_name: string;
  relationship: string;
  guardian_contact: string;
  signed_at: string;
  withdrawn_at: string | null;
  superseded_at: string | null;
};

const COLUMNS =
  'participant_id, athlete_name, guardian_name, relationship, guardian_contact, signed_at, withdrawn_at, superseded_at';

function toRecord(row: Row): ConsentRecord {
  return {
    participantId: row.participant_id,
    athleteName: row.athlete_name,
    guardianName: row.guardian_name,
    relationship: (RELATIONSHIPS as readonly string[]).includes(row.relationship)
      ? (row.relationship as Relationship)
      : 'guardian',
    guardianContact: row.guardian_contact,
    signedAt: row.signed_at,
    withdrawnAt: row.withdrawn_at,
    supersededAt: row.superseded_at,
  };
}

export type ConsentStatus =
  /** A live consent: signed, not withdrawn, not replaced by a newer one. */
  | { kind: 'given'; record: ConsentRecord }
  /** The most recent consent was withdrawn, and nobody has signed since. */
  | { kind: 'withdrawn'; record: ConsentRecord }
  /** Never given in the app. */
  | { kind: 'missing' };

/**
 * Where a set of consents leaves one athlete or account.
 *
 * Pure. Superseded rows are history and never decide anything; of the rest,
 * a live one wins, and otherwise the latest withdrawal is what is said.
 */
export function statusOf(records: ConsentRecord[]): ConsentStatus {
  const current = records.filter((r) => r.supersededAt === null);
  const live = current.find((r) => r.withdrawnAt === null);
  if (live) return { kind: 'given', record: live };
  const withdrawn = current
    .filter((r) => r.withdrawnAt !== null)
    .sort((a, b) => (b.withdrawnAt ?? '').localeCompare(a.withdrawnAt ?? ''))[0];
  return withdrawn ? { kind: 'withdrawn', record: withdrawn } : { kind: 'missing' };
}

/** This account's own consent. Row level security limits the read to it. */
export async function fetchMyGuardianConsent(): Promise<ConsentStatus> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return { kind: 'missing' };
  const { data, error } = await supabase
    .from('guardian_consents')
    .select(COLUMNS)
    .eq('user_id', userId)
    .order('signed_at', { ascending: false })
    .returns<Row[]>();
  if (error) throw asError(error);
  return statusOf((data ?? []).map(toRecord));
}

/**
 * Every consent a coach can see, by athlete.
 *
 * Row level security answers "whose": a coach reads their own squad's.
 */
export async function fetchSquadGuardianConsents(): Promise<Record<string, ConsentStatus>> {
  const { data, error } = await supabase
    .from('guardian_consents')
    .select(COLUMNS)
    .not('participant_id', 'is', null)
    .returns<Row[]>();
  if (error) throw asError(error);
  return squadStatuses((data ?? []).map(toRecord));
}

/** Pure: group a squad's consents and say where each athlete stands. */
export function squadStatuses(records: ConsentRecord[]): Record<string, ConsentStatus> {
  const byAthlete: Record<string, ConsentRecord[]> = {};
  for (const r of records) {
    if (r.participantId === null) continue;
    (byAthlete[r.participantId] ??= []).push(r);
  }
  return Object.fromEntries(Object.entries(byAthlete).map(([id, rs]) => [id, statusOf(rs)]));
}

/**
 * Whether this account has to stop at the guardian consent screen.
 *
 * True only for an account linked to an athlete with no live consent. A
 * coach is never asked; an account not linked to anybody is on `/welcome`,
 * which asks there. The root layout asks on every navigation so that a deep
 * link, a restored route or a reload cannot land behind the gate, so the
 * answer is remembered per account; recording or withdrawing clears it.
 */
let cached: { userId: string; needed: boolean } | null = null;

export function invalidateGuardianStatus(): void {
  cached = null;
}

/**
 * The same question `isCoach` in coach.ts asks, asked here so this module
 * and coach.ts do not import each other.
 */
async function holdsCoachRole(): Promise<boolean> {
  const { data, error } = await supabase
    .from('team_members')
    .select('role')
    .eq('role', 'coach')
    .limit(1)
    .maybeSingle();
  if (error) throw asError(error);
  return data !== null;
}

export async function needsGuardianConsent(userId: string): Promise<boolean> {
  if (cached !== null && cached.userId === userId) return cached.needed;
  let needed = false;
  if (!(await holdsCoachRole()) && (await claimedParticipantId()) !== null) {
    needed = (await fetchMyGuardianConsent()).kind !== 'given';
  }
  cached = { userId, needed };
  return needed;
}

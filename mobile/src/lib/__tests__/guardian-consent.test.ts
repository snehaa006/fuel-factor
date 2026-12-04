import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  draftProblems,
  EMPTY_DRAFT,
  NOTICE_VERSION,
  noticeText,
  sameName,
  squadStatuses,
  STATEMENTS,
  statusOf,
  type ConsentDraft,
  type ConsentRecord,
} from '@/lib/guardian-consent';
import { en } from '@/i18n/en';
import { id } from '@/i18n/id';

/**
 * A parent or guardian's consent, given in the app (UU PDP 2022).
 *
 * Asked for on 4 December 2026: in onboarding rather than only on paper;
 * saying what is collected, where it is stored and for how long; signed by
 * the parent or guardian, not the athlete.
 */

const root = resolve(__dirname, '../../../..');
const sql = readFileSync(resolve(root, 'supabase/migrations/20261204000001_guardian_consent.sql'), 'utf8');

/** The migration with every comment dropped, so a check reads code, not prose. */
const code = sql
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n')
  .filter((line) => !line.trimStart().startsWith('--'))
  .join('\n');

const complete: ConsentDraft = {
  athleteName: 'Theo Example',
  guardianName: 'Parent Example',
  relationship: 'mother',
  guardianContact: '0812 0000 0000',
  signature: 'Parent Example',
  agreed: [...STATEMENTS],
};

const record = (over: Partial<ConsentRecord> = {}): ConsentRecord => ({
  participantId: 'p1',
  athleteName: 'Theo',
  guardianName: 'Parent Example',
  relationship: 'mother',
  guardianContact: '0812 0000 0000',
  signedAt: '2026-12-04T09:00:00Z',
  withdrawnAt: null,
  supersededAt: null,
  ...over,
});

describe('the form', () => {
  it('has nothing to complain about once everything is filled in', () => {
    expect(draftProblems(complete)).toEqual([]);
  });

  it('asks for everything on an empty form, in the order it asks', () => {
    expect(draftProblems(EMPTY_DRAFT)).toEqual([
      'athlete-name',
      'guardian-name',
      'relationship',
      'contact',
      'statements',
      'signature',
    ]);
  });

  it('needs every one of the four statements, not most of them', () => {
    for (const left of STATEMENTS) {
      const agreed = STATEMENTS.filter((s) => s !== left);
      expect(draftProblems({ ...complete, agreed })).toEqual(['statements']);
    }
  });

  it('asks separately for storage outside Indonesia', () => {
    expect(STATEMENTS).toContain('cross_border');
  });

  it('takes the parent’s own name as the signature, whatever the case or spacing', () => {
    expect(sameName('  parent   EXAMPLE ', 'Parent Example')).toBe(true);
    expect(draftProblems({ ...complete, signature: 'parent example' })).toEqual([]);
  });

  it('will not take the athlete’s name, or nothing, as the signature', () => {
    expect(draftProblems({ ...complete, signature: 'Theo Example' })).toEqual(['signature']);
    expect(sameName('', '')).toBe(false);
  });
});

describe('the notice that is stored with the consent', () => {
  const text = noticeText(en, 'Theo');

  it('says which version it is', () => {
    expect(text).toContain(NOTICE_VERSION);
  });

  it('says what is collected', () => {
    expect(text).toContain('What we collect');
    expect(text).toMatch(/food and drink they log/);
    expect(text).toMatch(/health data/);
  });

  it('says where it is stored, and that it is outside Indonesia', () => {
    expect(text).toMatch(/Singapore/);
    expect(text).toMatch(/outside Indonesia/);
  });

  it('says how long it is kept', () => {
    expect(text).toContain('How long we keep it');
    expect(text).toMatch(/12 months/);
  });

  it('says how to withdraw', () => {
    expect(text).toMatch(/withdraw this consent at any time/);
  });

  it('names the athlete in every statement that is about them', () => {
    expect(text).toContain('I am the parent or legal guardian of Theo, who is under 18.');
    expect(text).toContain('Theo’s data');
  });

  it('carries every statement that was ticked', () => {
    expect(text.match(/^\[x\] /gm)).toHaveLength(STATEMENTS.length);
  });

  it('is in Bahasa for a parent who reads Bahasa', () => {
    const bahasa = noticeText(id, 'Theo');
    expect(bahasa).not.toBe(text);
    expect(bahasa).toMatch(/Singapura/);
    expect(bahasa).toContain(NOTICE_VERSION);
  });

  it('falls back to “your child” rather than an empty name', () => {
    expect(noticeText(en, '   ')).toContain('I am the parent or legal guardian of your child');
  });
});

describe('where a set of consents leaves an athlete', () => {
  it('is missing with nothing signed', () => {
    expect(statusOf([])).toEqual({ kind: 'missing' });
  });

  it('is given by a live consent', () => {
    expect(statusOf([record()]).kind).toBe('given');
  });

  it('is withdrawn when the last one was, and nothing has been signed since', () => {
    const withdrawn = record({ withdrawnAt: '2026-12-05T09:00:00Z' });
    expect(statusOf([withdrawn])).toEqual({ kind: 'withdrawn', record: withdrawn });
  });

  it('is given again once a parent signs after withdrawing', () => {
    const withdrawn = record({ withdrawnAt: '2026-12-05T09:00:00Z' });
    const again = record({ signedAt: '2026-12-06T09:00:00Z' });
    expect(statusOf([withdrawn, again])).toEqual({ kind: 'given', record: again });
  });

  it('never lets a superseded consent decide anything', () => {
    expect(statusOf([record({ supersededAt: '2026-12-05T09:00:00Z' })])).toEqual({ kind: 'missing' });
  });

  it('groups a squad’s consents by athlete', () => {
    const statuses = squadStatuses([
      record({ participantId: 'p1' }),
      record({ participantId: 'p2', withdrawnAt: '2026-12-05T09:00:00Z' }),
      record({ participantId: null }),
    ]);
    expect(Object.keys(statuses).sort()).toEqual(['p1', 'p2']);
    expect(statuses.p1.kind).toBe('given');
    expect(statuses.p2.kind).toBe('withdrawn');
  });
});

describe('the database enforces it, not only the screen', () => {
  it('refuses to make an account an athlete without a live consent', () => {
    expect(code).toMatch(
      /create trigger require_guardian_consent\s+before insert or update of user_id on public\.participant_profiles/
    );
    expect(code).toMatch(/raise exception 'a parent or guardian has to give consent in the app first'/);
  });

  it('gives phones no way to write a consent except through the two functions', () => {
    expect(code).toMatch(/revoke insert, update, delete on public\.guardian_consents from anon, authenticated/);
    expect(code).not.toMatch(/create policy[^;]*for (insert|update|delete|all)[^;]*guardian_consents/i);
    expect(code).not.toMatch(/create policy[^;]*on public\.guardian_consents\s+for (insert|update|delete|all)/i);
  });

  it('gives anon nothing', () => {
    expect(code).toMatch(/revoke select on public\.guardian_consents from anon/);
    expect(code).not.toMatch(/grant [^;]* to anon/);
  });

  it('requires all four statements by code', () => {
    expect(code).toMatch(/array\['is_guardian', 'collection', 'cross_border', 'education'\]/);
    expect(code).toMatch(/'is_guardian', 'collection', 'cross_border', 'education'/);
    for (const s of STATEMENTS) expect(code).toContain(`'${s}'`);
  });

  it('requires the signature to be the guardian’s name, in the table as well as the function', () => {
    expect(code).toMatch(/constraint guardian_consents_signature_matches/);
    expect(code).toMatch(/raise exception 'the signature has to be the parent or guardian''s full name'/);
  });

  it('refuses a coach account', () => {
    expect(code).toMatch(/raise exception 'this account is signed in as a coach'/);
  });

  it('keeps the exact notice that was shown', () => {
    expect(code).toMatch(/notice_text\s+text not null/);
    expect(code).toMatch(/notice_version\s+text not null/);
  });

  it('withdraws with a timestamp, never a delete', () => {
    expect(code).toMatch(/set withdrawn_at = now\(\)/);
    expect(code).not.toMatch(/delete from public\.guardian_consents/);
  });

  it('takes the coach’s access away on withdrawal, everywhere, in one place', () => {
    expect(code).toMatch(
      /create or replace function private\.coaches_participant[\s\S]*?private\.on_my_squad\(p_participant\)\s+and not private\.consent_withdrawn\(p_participant\)/
    );
  });

  it('never exports it: the research tier mirror is untouched', () => {
    expect(code).not.toMatch(/consent_signed/);
  });

  it('translates every message the database can refuse with', () => {
    const messages = Array.from(code.matchAll(/raise exception '((?:[^']|'')*)'/g), (m) =>
      m[1].replace(/''/g, "'")
    );
    expect(messages.length).toBeGreaterThan(4);
    const errors = (id as unknown as { errors: Record<string, string> }).errors;
    for (const m of messages) {
      if (m === 'not signed in') continue; // translated since the first migration
      expect(errors[m]).toBeTruthy();
    }
  });
});

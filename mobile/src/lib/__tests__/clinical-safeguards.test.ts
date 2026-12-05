import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { DEMO_RULES } from '@/lib/__fixtures__/today';
import {
  flagsFor,
  isLowEnergy,
  judgedKcal,
  LOW_ENERGY_AT_OR_BELOW,
  LOW_ENERGY_DAYS,
  LOW_INTAKE_KCAL,
  longestLowEnergyRun,
  lowIntakeDays,
  toCoachView,
  type DayRollUp,
} from '@/lib/coach';
import type { ConsentRecord } from '@/lib/guardian-consent';
import { cardMentionsSupplement, mentionsSupplement } from '@/lib/safeguards';
import { en } from '@/i18n/en';
import { id } from '@/i18n/id';

/**
 * The clinical safeguards asked for on 4 December 2026, "non-negotiables
 * before we scale":
 *
 *   1. language is always "add more of X", never "you ate too little";
 *   2. under ~1,200 kcal a day goes to the coach dashboard only;
 *   3. low energy three or more days running alerts the coach to consult a
 *      dietitian;
 *   4. every advice screen says "Fuel Factor is a nutrition education tool,
 *      not a clinical service";
 *   5. supplement entries say "Speak to a doctor before starting any
 *      supplement".
 */

const root = resolve(__dirname, '../../../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

const day = (over: Partial<DayRollUp> = {}): DayRollUp => ({
  date: '2026-11-01',
  breakfast: true,
  urineColour: null,
  dayType: 'training',
  carbsEaten: null,
  position: null,
  ...over,
});

describe('the two sentences, word for word', () => {
  it('carries the education line exactly as asked', () => {
    expect(en.safeguards.education).toBe(
      'Fuel Factor is a nutrition education tool, not a clinical service'
    );
  });

  it('carries the supplement line exactly as asked', () => {
    expect(en.safeguards.supplement).toBe('Speak to a doctor before starting any supplement');
  });

  it('has both in Bahasa, and not as the English', () => {
    expect(id.safeguards.education).toMatch(/edukasi gizi/);
    expect(id.safeguards.education).toMatch(/bukan layanan klinis/);
    expect(id.safeguards.supplement).toMatch(/dokter/);
    expect(id.safeguards.supplement).toMatch(/suplemen/);
  });
});

describe('under ~1,200 kcal: the coach’s flag, never the athlete’s', () => {
  it('is the figure that was asked for', () => {
    expect(LOW_INTAKE_KCAL).toBe(1200);
  });

  it('flags a complete day under the figure', () => {
    const flags = flagsFor([day({ date: '2026-11-01', kcalEaten: 1100 })]);
    expect(flags).toEqual([
      expect.objectContaining({ code: 'low_intake', days: 1, latest: '2026-11-01' }),
    ]);
  });

  it('does not flag a day at or above it', () => {
    expect(flagsFor([day({ kcalEaten: 1200 }), day({ kcalEaten: 2400 })])).toEqual([]);
  });

  it('counts every such day in the window and names the latest', () => {
    const low = lowIntakeDays([
      day({ date: '2026-11-01', kcalEaten: 900 }),
      day({ date: '2026-11-02', kcalEaten: 2000 }),
      day({ date: '2026-11-03', kcalEaten: 1150 }),
    ]);
    expect(low.map((d) => d.date)).toEqual(['2026-11-01', '2026-11-03']);
  });

  it('never judges a day it cannot see the whole of', () => {
    // A low total on a half-logged day is a gap in the log, not in the
    // athlete's eating, and flagging it would be a false alarm about a child.
    expect(flagsFor([day({ kcalEaten: null }), day({ kcalEaten: undefined })])).toEqual([]);
  });

  describe('which days are judged', () => {
    const summed = { grams: 100, itemsWithoutFigures: 0, kcal: 900, itemsWithoutKcal: 0 };
    const log = { log_date: '2026-11-01', breakfast: true, lunch: true, dinner: true };

    it('judges a finished day with breakfast, lunch and dinner and every figure known', () => {
      expect(judgedKcal(log, summed, '2026-11-02')).toBe(900);
    });

    it('does not judge today, which is not over', () => {
      expect(judgedKcal(log, summed, '2026-11-01')).toBeNull();
    });

    it('does not judge a day with a main meal unlogged', () => {
      expect(judgedKcal({ ...log, lunch: false }, summed, '2026-11-02')).toBeNull();
      expect(judgedKcal({ ...log, dinner: false }, summed, '2026-11-02')).toBeNull();
      expect(judgedKcal({ ...log, breakfast: false }, summed, '2026-11-02')).toBeNull();
    });

    it('does not judge a day holding a food with no kcal figure', () => {
      expect(judgedKcal(log, { ...summed, itemsWithoutKcal: 1 }, '2026-11-02')).toBeNull();
    });

    it('does not judge a day with no food summed at all', () => {
      expect(judgedKcal(log, undefined, '2026-11-02')).toBeNull();
    });
  });

  it('reads it off the logs in the dashboard roll-up', () => {
    const view = toCoachView(
      [{ id: 'p1', name: 'Athlete', weight_kg: 60 }],
      [
        {
          id: 'l1',
          participant_id: 'p1',
          log_date: '2026-11-01',
          day_type: 'training',
          breakfast: true,
          lunch: true,
          dinner: true,
          urine_colour: null,
        },
      ],
      { l1: { grams: 100, itemsWithoutFigures: 0, kcal: 1000, itemsWithoutKcal: 0 } },
      '2026-11-02',
      14,
      null
    );
    expect(view.athletes[0].flags.map((f) => f.code)).toContain('low_intake');
  });

  it('is never written into anything the athlete reads', () => {
    // Foods carry their kcal on the athlete's screens, as a label does; the
    // 1,200 line itself appears only in the coach's entries, in either
    // language.
    for (const dictionary of [en, id]) {
      const athleteFacing = JSON.stringify({ ...dictionary, coach: undefined }, (_k, v) =>
        typeof v === 'function' ? String(v) : v
      );
      expect(athleteFacing).not.toMatch(/1[.,]?200/);
    }
    expect(en.coach.flagLowIntakeDetail(2, '1,200', '1 Nov')).toMatch(/never shown/);
  });
});

describe('low energy three days running: consult a dietitian', () => {
  it('uses the check-in’s own bottom band', () => {
    // The tracker's 1–10 scale reads 1–3 as "Exhausted / No focus / Barely
    // functional", the band the check-in itself names as low.
    expect(LOW_ENERGY_AT_OR_BELOW).toBe(3);
    expect(LOW_ENERGY_DAYS).toBe(3);
    expect(isLowEnergy(3, null)).toBe(true);
    expect(isLowEnergy(4, 4)).toBe(false);
    expect(isLowEnergy(8, 2)).toBe(true);
    expect(isLowEnergy(null, undefined)).toBeNull();
  });

  const run = (...lows: (boolean | null)[]) =>
    lows.map((lowEnergy, i) => day({ date: `2026-11-0${i + 1}`, lowEnergy }));

  it('alerts on three check-ins in a row', () => {
    const flags = flagsFor(run(true, true, true));
    expect(flags).toEqual([
      expect.objectContaining({ code: 'low_energy', days: 3, latest: '2026-11-03' }),
    ]);
  });

  it('does not alert on two', () => {
    expect(flagsFor(run(true, true, false, true))).toEqual([]);
  });

  it('carries the run over a day with no rating, rather than breaking or counting it', () => {
    expect(longestLowEnergyRun(run(true, null, true, true))).toEqual({
      length: 3,
      endedOn: '2026-11-04',
    });
  });

  it('says to consult a dietitian, on the coach’s screen', () => {
    expect(en.coach.flagLowEnergy).toMatch(/consult a dietitian/i);
  });
});

describe('the education line on every advice screen', () => {
  // Each screen that gives advice renders `EducationNote`.
  const screens = [
    'mobile/src/app/today.tsx',
    'mobile/src/app/meals.tsx',
    'mobile/src/app/learn/index.tsx',
    'mobile/src/app/learn/[week].tsx',
    'mobile/src/app/learn/quiz/[week].tsx',
    'mobile/src/components/gap-report.tsx',
    'mobile/src/components/did-you-know.tsx',
  ];

  it.each(screens)('%s draws it', (path) => {
    expect(read(path)).toMatch(/<EducationNote\b/);
  });
});

describe('a supplement, wherever it is mentioned', () => {
  it('is caught by name, in either language', () => {
    expect(mentionsSupplement('Only supplement what food cannot fix.')).toBe(true);
    expect(mentionsSupplement('Hanya pakai suplemen untuk yang tidak bisa dipenuhi makanan.')).toBe(true);
    expect(mentionsSupplement('Which supplement did the lesson say this group should consider?')).toBe(true);
  });

  it('is caught by dose, where the sentence never says the word', () => {
    expect(mentionsSupplement('All athletes should consider 1,000–2,000IU D3.')).toBe(true);
    expect(mentionsSupplement('1.000–2.000 IU D3')).toBe(true);
  });

  it('leaves food alone', () => {
    expect(mentionsSupplement('Add a carb to this meal. Nasi, ubi jalar or roti all count.')).toBe(false);
    expect(mentionsSupplement('Indoor training in Jakarta', null, undefined)).toBe(false);
  });

  it('looks through every part of a lesson card', () => {
    const card = {
      id: 'c',
      kind: 'timing' as const,
      heading: 'Vitamin D',
      body: null,
      sourceNote: null,
      points: [{ id: 'p', label: 'Who', value: null, detail: 'All athletes should consider 1,000–2,000IU D3' }],
    };
    expect(cardMentionsSupplement(card)).toBe(true);
    expect(cardMentionsSupplement({ ...card, points: [] })).toBe(false);
  });

  it('finds every supplement sentence the programme seeded', () => {
    // Every quoted sentence in the seeds that names a supplement or a dose
    // has to be one the app would put the doctor line under.
    const seeds = [
      'supabase/seed/0014_week4_lessons.sql',
      'supabase/seed/0019_daily_facts.sql',
      'supabase/seed/0021_daily_facts_friendly.sql',
      'supabase/seed/0022_weekly_quiz.sql',
    ];
    const sentences = seeds.flatMap((p) => literals(read(p))).filter((s) => /supplement|suplemen|IU\b/i.test(s));
    expect(sentences.length).toBeGreaterThan(3);
    for (const s of sentences) expect(mentionsSupplement(s)).toBe(true);
  });

  it('is under the field where an athlete writes one down', () => {
    expect(read('mobile/src/components/recall-fields.tsx')).toMatch(
      /-supplements`\}[\s\S]{0,120}<SupplementNote/
    );
  });
});

describe('advice says what to add, never what was missing', () => {
  // Phrases that describe a shortfall to the athlete.
  const DEFICIT = /too little|not enough|at 0 ?g|is missed|you missed|you only|ate too|under-?eat|tidak cukup|terlalu sedikit|terlewat/i;

  it('holds for every advice sentence the app carries', () => {
    for (const rule of DEMO_RULES) {
      expect(rule.message_en).not.toMatch(DEFICIT);
      if (rule.message_id) expect(rule.message_id).not.toMatch(DEFICIT);
    }
  });

  it('holds for every advice sentence seeded, in both languages', () => {
    const seeds = [
      'supabase/seed/0002_week1_programme.sql',
      'supabase/seed/0010_week2_programme.sql',
      'supabase/seed/0015_week3_week4_advice.sql',
      'supabase/seed/0018_advice_bahasa.sql',
      'supabase/seed/0025_add_framed_advice.sql',
    ];
    for (const p of seeds) {
      for (const s of literals(read(p))) expect(s).not.toMatch(DEFICIT);
    }
  });

  it('rewrites the three sentences on a database already seeded, leading with what to add', () => {
    const sql = read('supabase/seed/0025_add_framed_advice.sql');
    for (const code of ['no_carbs_in_slot', 'urine_five_or_worse', 'no_protein_breakfast']) {
      expect(sql).toContain(`'${code}'`);
    }
    const sentences = literals(sql).filter((s) => s.length > 30);
    expect(sentences).toHaveLength(6);
    for (const s of sentences) expect(s).toMatch(/^(Add|Tambah)/);
    // Still the dietitian's to sign off: this seed does not mark them reviewed.
    expect(sql).not.toMatch(/reviewed_by\s*=/);
  });
});

/** Every single-quoted literal in a SQL file, comments dropped, '' unescaped. */
function literals(sql: string): string[] {
  const code = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
  return Array.from(code.matchAll(/'((?:[^']|'')*)'/g), (m) => m[1].replace(/''/g, "'"));
}

describe('the roll-up carries each athlete’s consent', () => {
  const record: ConsentRecord = {
    participantId: 'p1',
    athleteName: 'Athlete',
    guardianName: 'Parent',
    relationship: 'father',
    guardianContact: '0812 0000 0000',
    signedAt: '2026-12-04T09:00:00Z',
    withdrawnAt: null,
    supersededAt: null,
  };

  it('marks an athlete with nothing signed in the app as missing', () => {
    const view = toCoachView([{ id: 'p1', name: 'Athlete', weight_kg: 60 }], [], {}, '2026-12-04', 14, null);
    expect(view.athletes[0].consent).toEqual({ kind: 'missing' });
  });

  it('carries a live consent through', () => {
    const view = toCoachView([{ id: 'p1', name: 'Athlete', weight_kg: 60 }], [], {}, '2026-12-04', 14, null, null, {
      p1: { kind: 'given', record },
    });
    expect(view.athletes[0].consent).toEqual({ kind: 'given', record });
  });

  it('names a withdrawn athlete the database no longer shows, rather than letting them vanish', () => {
    const view = toCoachView([], [], {}, '2026-12-06', 14, null, null, {
      p1: { kind: 'withdrawn', record: { ...record, withdrawnAt: '2026-12-05T10:00:00Z' } },
    });
    expect(view.withdrawn).toEqual([
      { participantId: 'p1', name: 'Athlete', withdrawnAt: '2026-12-05T10:00:00Z' },
    ]);
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { CalendarEvent } from '@/lib/calendar-events';
import {
  MATCH_TEMPLATE,
  NIGHT_BEFORE_REMINDER,
  TRAINING_TEMPLATE,
  planFor,
  stepSummary,
  stepsOn,
} from '@/lib/meal-timing';
import type { MealTemplate } from '@/lib/meal-templates';

// The templates exactly as seed 0024 holds them, so these tests fail the day
// the programme's wording and this file's arithmetic part ways.
const seed = readFileSync(resolve(__dirname, '../../../../supabase/seed/0024_meal_templates.sql'), 'utf8');
const unquote = (s: string) => s.replace(/''/g, "'");
const text = "'((?:[^']|'')*)'";
const maybe = `(?:${text}|NULL)`;
const opt = (s: string | undefined) => (s === undefined ? null : unquote(s));
const seededSteps = [
  ...seed.matchAll(
    new RegExp(`\\('([a-z_]+)', (\\d),\\s*${maybe}, ${maybe},\\s*${maybe}, ${maybe},\\s*${text},\\s*${text}\\)`, 'g')
  ),
].map((m) => ({
  code: m[1],
  step: {
    position: Number(m[2]),
    timeLabel: opt(m[3]),
    timeLabelId: opt(m[4]),
    heading: opt(m[5]),
    headingId: opt(m[6]),
    detail: unquote(m[7]),
    detailId: unquote(m[8]),
  },
}));
const TEMPLATES: MealTemplate[] = [TRAINING_TEMPLATE, MATCH_TEMPLATE].map((code) => ({
  code,
  title: code,
  titleId: null,
  intro: null,
  introId: null,
  source: 'seed',
  steps: seededSteps.filter((s) => s.code === code).map((s) => s.step),
}));

const at = (h: number, m = 0) => h * 60 + m;

function event(over: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    id: 'e1',
    kind: 'training',
    date: '2026-12-10',
    startsAt: at(16),
    endsAt: at(17, 30),
    title: null,
    seriesId: null,
    owner: 'squad',
    ...over,
  };
}

const timing = (steps: ReturnType<typeof planFor>) =>
  steps.map((s) => [s.step.position, s.date, s.from, s.until, s.remindAt]);

describe('a training session takes the "Around training" template, on its clock', () => {
  it('puts each step at the time the template names', () => {
    // "PRE-TRAINING (1–2 HRS BEFORE)" a 16:00 session is 14:00 to 15:00;
    // "POST-TRAINING (WITHIN 30 MIN)" of a 17:30 end is 17:30 to 18:00.
    expect(timing(planFor(event(), TEMPLATES))).toEqual([
      [1, '2026-12-10', at(14), at(15), at(14)],
      [2, '2026-12-10', at(16), at(17, 30), null],
      [3, '2026-12-10', at(17, 30), at(18), at(17, 30)],
    ]);
  });

  it('gives recovery no clock and no reminder when the end was not given', () => {
    const [, , post] = planFor(event({ endsAt: null }), TEMPLATES);
    expect([post.from, post.until, post.remindAt]).toEqual([null, null, null]);
  });

  it('never moves a step to the day before', () => {
    // A 01:00 session's "1–2 hours before" is yesterday evening: no clock
    // rather than a wrong one.
    const [pre] = planFor(event({ startsAt: at(1), endsAt: at(2) }), TEMPLATES);
    expect([pre.from, pre.until, pre.remindAt]).toEqual([null, null, null]);
  });
});

describe('a match takes the "Game day" template', () => {
  const match = event({ id: 'm1', kind: 'match', startsAt: at(9), endsAt: at(10, 30) });

  it('puts the night before on the day before, at the app’s evening reminder', () => {
    expect(timing(planFor(match, TEMPLATES))).toEqual([
      [1, '2026-12-09', null, null, NIGHT_BEFORE_REMINDER],
      [2, '2026-12-10', null, null, null],
      [3, '2026-12-10', at(8), null, at(8)],
      [4, '2026-12-10', at(9), at(10, 30), null],
      [5, '2026-12-10', at(10, 30), at(11), at(10, 30)],
    ]);
    expect(NIGHT_BEFORE_REMINDER).toBe(at(18));
  });

  it('keeps every step’s own words', () => {
    const plan = planFor(match, TEMPLATES);
    expect(plan.map((s) => s.step.timeLabel)).toEqual([
      'NIGHT BEFORE', 'MORNING', '1 HR BEFORE', 'DURING', 'WITHIN 30 MIN',
    ]);
    expect(plan[2].step.heading).toBe('Top-up snack + 500mL fluid');
  });
});

describe('a template reworded later', () => {
  it('keeps the step but drops its clock rather than keep a time the words no longer say', () => {
    const reworded = TEMPLATES.map((t) =>
      t.code !== TRAINING_TEMPLATE
        ? t
        : {
            ...t,
            steps: t.steps.map((s) =>
              s.position === 1 ? { ...s, timeLabel: 'PRE-TRAINING (2–3 HRS BEFORE)' } : s
            ),
          }
    );
    const [pre] = planFor(event(), reworded);
    expect(pre.step.timeLabel).toBe('PRE-TRAINING (2–3 HRS BEFORE)');
    expect([pre.from, pre.remindAt]).toEqual([null, null]);
  });

  it('gives nothing when the templates are not loaded', () => {
    expect(planFor(event(), [])).toEqual([]);
  });
});

describe('stepsOn', () => {
  it('is today’s sessions and the night before tomorrow’s match', () => {
    const events = [
      event({ id: 't', date: '2026-12-09' }),
      event({ id: 'm', kind: 'match', date: '2026-12-10', startsAt: at(9), endsAt: null }),
      event({ id: 'later', kind: 'match', date: '2026-12-12' }),
    ];
    const steps = stepsOn('2026-12-09', events, TEMPLATES);
    expect(steps.map((s) => `${s.eventId}:${s.step.position}`)).toEqual(['t:1', 't:2', 't:3', 'm:1']);
  });

  it('is nothing on a day with no session and no match tomorrow', () => {
    expect(stepsOn('2026-12-01', [event()], TEMPLATES)).toEqual([]);
  });
});

describe('stepSummary', () => {
  it('is the heading when there is one', () => {
    expect(stepSummary('Top-up snack + 500mL fluid', 'Pisang...')).toBe('Top-up snack + 500mL fluid');
  });

  it('is the "Best options" line otherwise, in either language', () => {
    const [pre] = planFor(event(), TEMPLATES);
    expect(stepSummary(pre.step.heading, pre.step.detail)).toBe(
      'Best options: 1–2 pisang · roti gandum + selai kacang · ubi jalar rebus · oat dengan susu'
    );
    expect(stepSummary(pre.step.headingId, pre.step.detailId!)).toMatch(/^Pilihan terbaik: 1–2 pisang/);
  });

  it('falls back to the first line', () => {
    expect(stepSummary(null, '\nSip every 15–20 min\nmore')).toBe('Sip every 15–20 min');
  });
});

import { shiftDate } from './clock';
import type { CalendarEvent } from './calendar-events';
import type { MealStep, MealTemplate } from './meal-templates';
import type { Minutes } from './session';

/**
 * The programme's meal plan for one session or match, on the clock.
 *
 * Every word is the programme's: a training session takes the week 1 slide's
 * "Around training" template, a match the week 4 slide's "Game day" (seed
 * `0024`, the Meals screen). What this file adds is only the arithmetic the
 * templates already spell out -- "1–2 HRS BEFORE" a 16:00 session is 14:00 to
 * 15:00 -- so the athlete sees the suggestion at the time it applies to them.
 *
 * Each step's clock time is tied to the words of its label. If a template's
 * label is ever reworded so that it no longer says what the arithmetic
 * assumes, the step is still shown, in order, but with no time and no
 * reminder, rather than at a time the programme no longer says.
 *
 * One time is the app's own, not the programme's: the night-before reminder
 * goes off at NIGHT_BEFORE_REMINDER, because "carb-load dinner" names a meal,
 * not an hour.
 */

export const TRAINING_TEMPLATE = 'around_training';
export const MATCH_TEMPLATE = 'game_day';

/** 18:00, the evening before a match. The app's choice; see above. */
export const NIGHT_BEFORE_REMINDER: Minutes = 18 * 60;

export type PlannedStep = {
  /** Stable across reloads, so a reminder can be found and replaced. */
  key: string;
  eventId: string;
  templateCode: string;
  step: MealStep;
  /** The day the step falls on: the night before a match is the day before. */
  date: string;
  /** When it starts, or null where the template gives nothing to count from. */
  from: Minutes | null;
  /** When it ends, for a window ("14:00–15:00"); null for a moment or unknown. */
  until: Minutes | null;
  /** When a reminder goes off, or null for none (during play, unknown times). */
  remindAt: Minutes | null;
};

type Placement = Pick<PlannedStep, 'from' | 'until' | 'remindAt'> & { dayOffset: number };

type Anchor = {
  /** What the step's English label must still say for this placement to hold. */
  label: RegExp;
  place: (event: CalendarEvent) => Placement;
};

const NONE: Placement = { dayOffset: 0, from: null, until: null, remindAt: null };

const MINUTES_IN_DAY = 24 * 60;

/** A clock time on the event's own day, or null if the sum leaves it. */
function onTheDay(minutes: number | null): Minutes | null {
  if (minutes === null) return null;
  return minutes >= 0 && minutes < MINUTES_IN_DAY ? minutes : null;
}

const ANCHORS: Record<string, Record<number, Anchor>> = {
  [TRAINING_TEMPLATE]: {
    // "PRE-TRAINING (1–2 HRS BEFORE)"
    1: {
      label: /1[–-]2 HRS BEFORE/,
      place: (e) => {
        const from = onTheDay(e.startsAt - 120);
        // Half a window ("until 00:00") reads as a whole one: all or nothing.
        if (from === null) return NONE;
        return { dayOffset: 0, from, until: onTheDay(e.startsAt - 60), remindAt: from };
      },
    },
    // "DURING TRAINING (>60 MIN SESSIONS)": the session itself. No reminder:
    // the phone is in a bag.
    2: {
      label: /DURING TRAINING/,
      place: (e) => ({ dayOffset: 0, from: e.startsAt, until: e.endsAt, remindAt: null }),
    },
    // "POST-TRAINING (WITHIN 30 MIN)": from the end, if the end was given.
    3: {
      label: /WITHIN 30 MIN/,
      place: (e) =>
        e.endsAt === null
          ? NONE
          : { dayOffset: 0, from: e.endsAt, until: onTheDay(e.endsAt + 30), remindAt: e.endsAt },
    },
  },
  [MATCH_TEMPLATE]: {
    // "NIGHT BEFORE": carb-load dinner.
    1: {
      label: /NIGHT BEFORE/,
      place: () => ({ dayOffset: -1, from: null, until: null, remindAt: NIGHT_BEFORE_REMINDER }),
    },
    // "MORNING": breakfast and water on waking. Waking has no clock here.
    2: { label: /MORNING/, place: () => NONE },
    // "1 HR BEFORE": top-up snack and fluid.
    3: {
      label: /^1 HR BEFORE/,
      place: (e) => {
        const at = onTheDay(e.startsAt - 60);
        return { dayOffset: 0, from: at, until: null, remindAt: at };
      },
    },
    // "DURING": sips every 15–20 minutes.
    4: {
      label: /^DURING/,
      place: (e) => ({ dayOffset: 0, from: e.startsAt, until: e.endsAt, remindAt: null }),
    },
    // "WITHIN 30 MIN": recovery, from the final whistle if it was given.
    5: {
      label: /WITHIN 30 MIN/,
      place: (e) =>
        e.endsAt === null
          ? NONE
          : { dayOffset: 0, from: e.endsAt, until: onTheDay(e.endsAt + 30), remindAt: e.endsAt },
    },
  },
};

/** The template an event takes: "Around training", or "Game day" for a match. */
export function templateCodeFor(event: CalendarEvent): string {
  return event.kind === 'match' ? MATCH_TEMPLATE : TRAINING_TEMPLATE;
}

/**
 * One event's plan, every step of its template in the template's order.
 * Empty when the template is not loaded.
 */
export function planFor(event: CalendarEvent, templates: MealTemplate[]): PlannedStep[] {
  const code = templateCodeFor(event);
  const template = templates.find((t) => t.code === code);
  if (!template) return [];

  return [...template.steps]
    .sort((a, b) => a.position - b.position)
    .map((step) => {
      const anchor = ANCHORS[code]?.[step.position];
      const placed =
        anchor && step.timeLabel !== null && anchor.label.test(step.timeLabel) ? anchor.place(event) : NONE;
      return {
        key: `${event.id}:${code}:${step.position}`,
        eventId: event.id,
        templateCode: code,
        step,
        date: shiftDate(event.date, placed.dayOffset),
        from: placed.from,
        until: placed.until,
        remindAt: placed.remindAt,
      };
    });
}

/**
 * What applies on `date`: the steps of that day's events, and the night-before
 * step of the next day's matches. In order of the clock, untimed steps keeping
 * their place in their own plan.
 */
export function stepsOn(date: string, events: CalendarEvent[], templates: MealTemplate[]): PlannedStep[] {
  const tomorrow = shiftDate(date, 1);
  return events
    .filter((e) => e.date === date || e.date === tomorrow)
    .flatMap((e) => planFor(e, templates))
    .filter((s) => s.date === date);
}

/**
 * The line a reminder or a compact card shows from a step: its heading when it
 * has one ("Top-up snack + 500mL fluid"), otherwise the "Best options:" line of
 * its detail, otherwise the detail's first line.
 */
export function stepSummary(heading: string | null, detail: string): string {
  if (heading !== null && heading.trim() !== '') return heading.trim();
  const lines = detail.split('\n').map((l) => l.trim()).filter(Boolean);
  const options = lines.find((l) => /^(Best options|Pilihan terbaik)\s*:/i.test(l));
  return (options ?? lines[0] ?? '').trim();
}

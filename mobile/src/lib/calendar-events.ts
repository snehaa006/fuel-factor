import { uuid } from 'expo';

import { shiftDate } from './clock';
import { asError } from './errors';
import { formatTime, parseTime, type Minutes } from './session';
import { supabase } from './supabase';
import type { Tables, TablesInsert } from './database.types';

/**
 * The training and match calendar.
 *
 * Theo and Sofia, 3 December: "add calendars for each training session and
 * match day with times, so we can remind or support them with the meal
 * suggestions according to their performance times."
 *
 * Two kinds of event, one list. A squad event is the coach's, for the whole
 * team; an athlete's own is an extra session only they see. Row level security
 * decides who sees which (`20261206000001_training_calendar.sql`), so nothing
 * here filters by person: a coach asking gets the squad's, an athlete gets the
 * squad's and their own.
 *
 * Times are a local wall clock, as on Today's session card: minutes since
 * midnight on a YYYY-MM-DD date. No end time is "not said", and nothing
 * downstream guesses one.
 */

export type EventKind = 'training' | 'match';

export const EVENT_KINDS: readonly EventKind[] = ['training', 'match'];

export type CalendarEvent = {
  id: string;
  kind: EventKind;
  /** YYYY-MM-DD. */
  date: string;
  startsAt: Minutes;
  endsAt: Minutes | null;
  title: string | null;
  /** Shared by the rows added together as "every week". */
  seriesId: string | null;
  /** The coach's, for the squad; or the athlete's own. */
  owner: 'squad' | 'mine';
};

/** What the add form collects. */
export type EventDraft = {
  kind: EventKind;
  date: string;
  startsAt: Minutes;
  endsAt: Minutes | null;
  title: string;
  /** 1 is just this once; up to MAX_WEEKS is the same day and time each week. */
  weeks: number;
};

export const MAX_WEEKS = 12;
export const TITLE_MAX = 80;

/** Whose calendar a new event goes on. */
export type EventOwner = { teamId: string } | { participantId: string };

export type DraftProblem = 'end-before-start' | 'title-too-long' | 'weeks';

/** What is wrong with a draft, in the same terms as the table's checks, or null. */
export function draftProblem(draft: EventDraft): DraftProblem | null {
  if (draft.endsAt !== null && draft.endsAt <= draft.startsAt) return 'end-before-start';
  if (draft.title.trim().length > TITLE_MAX) return 'title-too-long';
  if (!Number.isInteger(draft.weeks) || draft.weeks < 1 || draft.weeks > MAX_WEEKS) return 'weeks';
  return null;
}

/**
 * The rows one draft becomes: the same day and time, `weeks` weeks running.
 * A repeat shares a series id so it can be taken off together; a one-off has
 * none.
 */
export function rowsFor(
  draft: EventDraft,
  owner: EventOwner,
  seriesId: string | null = draft.weeks > 1 ? uuid.v4() : null
): TablesInsert<'calendar_events'>[] {
  const title = draft.title.trim();
  return Array.from({ length: draft.weeks }, (_, week) => ({
    ...('teamId' in owner ? { team_id: owner.teamId } : { participant_id: owner.participantId }),
    kind: draft.kind,
    event_date: shiftDate(draft.date, week * 7),
    starts_at: formatTime(draft.startsAt) as string,
    ends_at: formatTime(draft.endsAt),
    title: title === '' ? null : title,
    series_id: seriesId,
  }));
}

/** A row as the app reads it. A row whose start cannot be read is left out. */
export function eventOf(row: Tables<'calendar_events'>): CalendarEvent | null {
  const startsAt = parseTime(row.starts_at);
  if (startsAt === null || (row.kind !== 'training' && row.kind !== 'match')) return null;
  return {
    id: row.id,
    kind: row.kind,
    date: row.event_date,
    startsAt,
    endsAt: parseTime(row.ends_at),
    title: row.title,
    seriesId: row.series_id,
    owner: row.team_id !== null ? 'squad' : 'mine',
  };
}

/** Earliest first: by day, then by start time. */
export function byTime(a: CalendarEvent, b: CalendarEvent): number {
  return a.date === b.date ? a.startsAt - b.startsAt : a.date < b.date ? -1 : 1;
}

/** Every event the caller may see from `from` to `to`, both included. */
export async function fetchEvents(from: string, to: string): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from('calendar_events')
    .select('*')
    .gte('event_date', from)
    .lte('event_date', to)
    .order('event_date')
    .order('starts_at');
  if (error) throw asError(error);
  return (data ?? [])
    .map((row) => eventOf(row as Tables<'calendar_events'>))
    .filter((e): e is CalendarEvent => e !== null)
    .sort(byTime);
}

export async function addEvents(draft: EventDraft, owner: EventOwner): Promise<void> {
  const problem = draftProblem(draft);
  if (problem !== null) throw new Error(problem);
  const { error } = await supabase.from('calendar_events').insert(rowsFor(draft, owner));
  if (error) throw asError(error);
}

/** Take one event off. */
export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from('calendar_events').delete().eq('id', id);
  if (error) throw asError(error);
}

/** Take a weekly event off from `fromDate` on, leaving the weeks already past. */
export async function deleteSeriesFrom(seriesId: string, fromDate: string): Promise<void> {
  const { error } = await supabase
    .from('calendar_events')
    .delete()
    .eq('series_id', seriesId)
    .gte('event_date', fromDate);
  if (error) throw asError(error);
}

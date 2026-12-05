import { useCallback, useEffect, useState } from 'react';

import { stringsFor } from '@/i18n';
import { shiftDate } from './clock';
import { fetchEvents, type CalendarEvent } from './calendar-events';
import { messageOf } from './errors';
import { fetchMealTemplates, type MealTemplate } from './meal-templates';
import { currentLanguage, useRemindersPreference } from './preferences';
import { remindersFor, syncReminders } from './reminders';
import { nowMinutes } from './session';

/** Four weeks: the programme's length, and as far ahead as the screens show. */
export const SCHEDULE_DAYS = 28;

export type ScheduleState =
  | { status: 'loading' }
  | { status: 'ready'; events: CalendarEvent[]; templates: MealTemplate[] }
  | { status: 'error'; message: string };

export type ScheduleController = ScheduleState & { reload: () => void };

/** The phone's own date, for reminders: never the time machine's. */
export function deviceToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * The calendar from `today` for four weeks, and the meal templates its plans
 * are made from.
 *
 * With `remind`, every load also puts the phone's meal reminders in step with
 * what it read -- when the athlete has turned them on. Opening Today or the
 * schedule is what keeps them current: a session the coach moves is moved on
 * the phone the next time either is opened. A failure there is silent; the
 * calendar on screen never depends on it.
 */
export function useSchedule(today: string, { remind = false }: { remind?: boolean } = {}): ScheduleController {
  const [state, setState] = useState<ScheduleState>({ status: 'loading' });
  const [nonce, setNonce] = useState(0);
  const reminders = useRemindersPreference();

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchEvents(today, shiftDate(today, SCHEDULE_DAYS - 1)), fetchMealTemplates()])
      .then(([events, templates]) => {
        if (active) setState({ status: 'ready', events, templates });
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: messageOf(error) });
      });
    return () => {
      active = false;
    };
  }, [today, nonce]);

  const ready = state.status === 'ready' ? state : null;
  useEffect(() => {
    if (!remind || ready === null || reminders !== 'on') return;
    const language = currentLanguage();
    const now = new Date();
    syncReminders(
      remindersFor(
        ready.events,
        ready.templates,
        { date: deviceToday(now), minutes: nowMinutes(now) },
        stringsFor(language),
        language
      )
    ).catch(() => {});
  }, [remind, ready, reminders]);

  return { ...state, reload };
}

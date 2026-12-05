import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { Strings } from '@/i18n';
import type { Language } from './preferences';
import { shiftDate } from './clock';
import type { CalendarEvent } from './calendar-events';
import { planFor, stepSummary } from './meal-timing';
import type { MealTemplate } from './meal-templates';
import { displayTime, type Minutes } from './session';

/**
 * Meal reminders: a notification on the phone at each time in the plan.
 *
 * Local notifications, scheduled by the phone itself from the calendar it has
 * already read. Nothing is sent from a server and no push token is asked for
 * or stored, so there is nothing new about the athlete anywhere but their own
 * phone.
 *
 * They are off until the athlete turns them on, and the phone asks its own
 * permission then. Turning them off, or signing out, takes every one of them
 * off the phone.
 *
 * **The APK already handed out cannot show them.** Its JavaScript arrives by
 * over-the-air update, but the notification module is native code, which only
 * a new build carries. Loading the module on a phone without it throws, so the
 * native half is asked for first and everything here is a quiet no-op without
 * it: that phone still has the calendar and the plan, on Today and on the
 * Schedule screen. A browser has no scheduled notifications at all.
 */

type Notifications = typeof import('expo-notifications');

export type ReminderSupport = 'ready' | 'web' | 'needs-update';

let loaded: Notifications | null | undefined;

/** The notifications module, or null where this phone or browser has none. */
export function notificationsModule(): Notifications | null {
  if (loaded !== undefined) return loaded;
  loaded = null;
  if (Platform.OS === 'web') return loaded;
  if (
    !requireOptionalNativeModule('ExpoNotificationScheduler') ||
    !requireOptionalNativeModule('ExpoNotificationPermissionsModule')
  ) {
    return loaded;
  }
  try {
    // Loaded only once the native half is known to be there; see above.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loaded = require('expo-notifications') as Notifications;
  } catch {
    loaded = null;
  }
  return loaded;
}

export function reminderSupport(): ReminderSupport {
  if (Platform.OS === 'web') return 'web';
  return notificationsModule() === null ? 'needs-update' : 'ready';
}

/** Every reminder this app schedules carries this, and nothing else does. */
export const REMINDER_PREFIX = 'ff-meal:';
/** Two weeks ahead; opening the app again schedules the weeks after. */
export const HORIZON_DAYS = 14;
/** Well under iOS's 64 pending notifications. */
export const MAX_REMINDERS = 48;
const CHANNEL = 'meal-reminders';

export type Reminder = {
  identifier: string;
  date: string;
  at: Minutes;
  title: string;
  body: string;
};

/** "PRE-TRAINING (1–2 HRS BEFORE)" as "Pre-training (1–2 hrs before)". */
export function sentenceCase(label: string): string {
  const lower = label.trim().toLocaleLowerCase();
  return lower.charAt(0).toLocaleUpperCase() + lower.slice(1);
}

/**
 * The reminders the calendar calls for from `now`, in the app's language.
 * Pure: the same calendar always gives the same list.
 */
export function remindersFor(
  events: CalendarEvent[],
  templates: MealTemplate[],
  now: { date: string; minutes: Minutes },
  t: Strings,
  language: Language
): Reminder[] {
  const last = shiftDate(now.date, HORIZON_DAYS);
  const reminders: Reminder[] = [];

  for (const event of events) {
    for (const planned of planFor(event, templates)) {
      if (planned.remindAt === null) continue;
      if (planned.date < now.date || planned.date > last) continue;
      if (planned.date === now.date && planned.remindAt <= now.minutes) continue;

      const { step } = planned;
      const label = (language === 'id' ? step.timeLabelId : null) ?? step.timeLabel ?? '';
      const heading = (language === 'id' ? step.headingId : null) ?? step.heading;
      const detail = (language === 'id' ? step.detailId : null) ?? step.detail;
      const summary = stepSummary(heading, detail);

      reminders.push({
        identifier: `${REMINDER_PREFIX}${planned.key}`,
        date: planned.date,
        at: planned.remindAt,
        title: t.schedule.reminderTitle(t.schedule.kinds[event.kind], displayTime(event.startsAt), event.title),
        body: label === '' ? summary : `${sentenceCase(label)}: ${summary}`,
      });
    }
  }

  return reminders
    .sort((a, b) => (a.date === b.date ? a.at - b.at : a.date < b.date ? -1 : 1))
    .slice(0, MAX_REMINDERS);
}

/** The phone's own clock time for a local date and minute. */
export function localDate(date: string, minutes: Minutes): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0);
}

let handlerSet = false;

function prepare(N: Notifications): void {
  if (handlerSet) return;
  handlerSet = true;
  // Shown even while the app is open: the athlete asked to be told.
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Whether the phone already lets the app notify. */
export async function remindersAllowed(): Promise<boolean> {
  const N = notificationsModule();
  if (!N) return false;
  try {
    return (await N.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Ask the phone. True when it says yes. */
export async function askForReminders(): Promise<boolean> {
  const N = notificationsModule();
  if (!N) return false;
  try {
    const current = await N.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await N.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Take every meal reminder off the phone. */
export async function clearReminders(): Promise<void> {
  const N = notificationsModule();
  if (!N) return;
  try {
    const scheduled = await N.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.identifier.startsWith(REMINDER_PREFIX))
        .map((n) => N.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch {
    // Nothing to take off, or a phone that cannot say: either way, done.
  }
}

export type SyncResult = 'scheduled' | 'unavailable' | 'not-allowed';

/**
 * Make the phone's meal reminders exactly `reminders`: the old ones off, these
 * on. Called whenever the calendar is read with reminders turned on.
 */
export async function syncReminders(reminders: Reminder[]): Promise<SyncResult> {
  const N = notificationsModule();
  if (!N) return 'unavailable';
  if (!(await remindersAllowed())) return 'not-allowed';
  prepare(N);
  try {
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(CHANNEL, {
        name: 'Meal reminders',
        importance: N.AndroidImportance.DEFAULT,
      });
    }
    await clearReminders();
    for (const r of reminders) {
      await N.scheduleNotificationAsync({
        identifier: r.identifier,
        content: { title: r.title, body: r.body, data: { url: '/schedule' } },
        trigger: {
          type: N.SchedulableTriggerInputTypes.DATE,
          date: localDate(r.date, r.at),
          channelId: CHANNEL,
        },
      });
    }
    return 'scheduled';
  } catch {
    return 'unavailable';
  }
}

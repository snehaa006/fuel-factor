import { Platform } from 'react-native';

import { en } from '@/i18n/en';
import { id } from '@/i18n/id';
import type { CalendarEvent } from '@/lib/calendar-events';
import type { MealTemplate } from '@/lib/meal-templates';

const mockOptional = jest.fn();
jest.mock('expo', () => ({ requireOptionalNativeModule: (name: string) => mockOptional(name) }));

const mockNotifications = {
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
};
jest.mock('expo-notifications', () => mockNotifications, { virtual: false });

type Reminders = typeof import('@/lib/reminders');

/** A fresh copy of the module: it remembers whether the native half was found. */
function load(): Reminders {
  let mod!: Reminders;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('@/lib/reminders');
  });
  return mod;
}

const TEMPLATES: MealTemplate[] = [
  {
    code: 'around_training', title: 'Around training', titleId: null, intro: null, introId: null, source: 's',
    steps: [
      { position: 1, timeLabel: 'PRE-TRAINING (1–2 HRS BEFORE)', timeLabelId: 'SEBELUM LATIHAN (1–2 JAM SEBELUMNYA)', heading: null, headingId: null,
        detail: 'Goal: Top up.\n\nBest options: 1–2 pisang · oat dengan susu', detailId: 'Tujuan: Isi.\n\nPilihan terbaik: 1–2 pisang · oat dengan susu' },
      { position: 2, timeLabel: 'DURING TRAINING (>60 MIN SESSIONS)', timeLabelId: null, heading: null, headingId: null, detail: 'Sip.', detailId: null },
      { position: 3, timeLabel: 'POST-TRAINING (WITHIN 30 MIN)', timeLabelId: 'SETELAH LATIHAN (DALAM 30 MENIT)', heading: null, headingId: null,
        detail: 'Best options: nasi + ayam', detailId: 'Pilihan terbaik: nasi + ayam' },
    ],
  },
  {
    code: 'game_day', title: 'Game day', titleId: null, intro: null, introId: null, source: 's',
    steps: [
      { position: 1, timeLabel: 'NIGHT BEFORE', timeLabelId: 'MALAM SEBELUMNYA', heading: 'Carb-load dinner + 8–9 hrs sleep', headingId: 'Makan malam tinggi karbohidrat', detail: 'Bigger rice portion.', detailId: null },
      { position: 2, timeLabel: 'MORNING', timeLabelId: null, heading: 'Breakfast', headingId: null, detail: 'x', detailId: null },
      { position: 3, timeLabel: '1 HR BEFORE', timeLabelId: '1 JAM SEBELUMNYA', heading: 'Top-up snack + 500mL fluid', headingId: 'Camilan tambahan + 500 mL cairan', detail: 'x', detailId: null },
    ],
  },
];

const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e', kind: 'training', date: '2026-12-10', startsAt: 16 * 60, endsAt: 17 * 60 + 30,
  title: null, seriesId: null, owner: 'squad', ...over,
});

const originalOS = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  mockOptional.mockReturnValue({});
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
});
afterAll(() => Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true }));

describe('remindersFor', () => {
  const { remindersFor, MAX_REMINDERS, REMINDER_PREFIX } = load();
  const now = { date: '2026-12-10', minutes: 9 * 60 };

  it('reminds before training, when it ends, and the evening before a match', () => {
    const list = remindersFor(
      [ev({ id: 't' }), ev({ id: 'm', kind: 'match', date: '2026-12-12', startsAt: 9 * 60, endsAt: null, title: 'vs Persija U16' })],
      TEMPLATES, now, en, 'en'
    );
    expect(list.map((r) => [r.identifier, r.date, r.at])).toEqual([
      [`${REMINDER_PREFIX}t:around_training:1`, '2026-12-10', 14 * 60],
      [`${REMINDER_PREFIX}t:around_training:3`, '2026-12-10', 17 * 60 + 30],
      [`${REMINDER_PREFIX}m:game_day:1`, '2026-12-11', 18 * 60],
      [`${REMINDER_PREFIX}m:game_day:3`, '2026-12-12', 8 * 60],
    ]);
    expect(list[0]).toMatchObject({
      title: 'Training 16:00',
      body: 'Pre-training (1–2 hrs before): Best options: 1–2 pisang · oat dengan susu',
    });
    expect(list[2]).toMatchObject({
      title: 'Match 09:00 · vs Persija U16',
      body: 'Night before: Carb-load dinner + 8–9 hrs sleep',
    });
  });

  it('speaks Bahasa when the app does', () => {
    const [first] = remindersFor([ev({ id: 't' })], TEMPLATES, now, id, 'id');
    expect(first.title).toBe('Latihan 16:00');
    expect(first.body).toBe('Sebelum latihan (1–2 jam sebelumnya): Pilihan terbaik: 1–2 pisang · oat dengan susu');
  });

  it('never schedules a time already past, or one beyond two weeks', () => {
    const late = { date: '2026-12-10', minutes: 15 * 60 };
    expect(remindersFor([ev({ id: 't' })], TEMPLATES, late, en, 'en').map((r) => r.at)).toEqual([17 * 60 + 30]);
    expect(remindersFor([ev({ date: '2026-12-09' })], TEMPLATES, now, en, 'en')).toEqual([]);
    expect(remindersFor([ev({ date: '2026-12-25' })], TEMPLATES, now, en, 'en')).toEqual([]);
  });

  it('stays under the phone’s limit', () => {
    const many = Array.from({ length: 40 }, (_, i) => ev({ id: `e${i}`, date: '2026-12-11' }));
    expect(remindersFor(many, TEMPLATES, now, en, 'en')).toHaveLength(MAX_REMINDERS);
  });
});

describe('localDate and sentenceCase', () => {
  const { localDate, sentenceCase } = load();
  it('is the phone’s own wall clock', () => {
    const d = localDate('2026-12-10', 14 * 60 + 15);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 10, 14, 15]);
  });
  it('does not shout', () => {
    expect(sentenceCase('WITHIN 30 MIN')).toBe('Within 30 min');
  });
});

describe('where reminders cannot work', () => {
  it('is a browser', () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const r = load();
    expect(r.reminderSupport()).toBe('web');
    expect(r.notificationsModule()).toBeNull();
  });

  it('is the APK built before the notification module: nothing is loaded, nothing throws', async () => {
    mockOptional.mockReturnValue(null);
    const r = load();
    expect(r.reminderSupport()).toBe('needs-update');
    expect(await r.syncReminders([])).toBe('unavailable');
    expect(await r.askForReminders()).toBe(false);
    await expect(r.clearReminders()).resolves.toBeUndefined();
    expect(mockOptional).toHaveBeenCalledWith('ExpoNotificationScheduler');
  });
});

describe('syncReminders on a phone that has the module', () => {
  it('schedules nothing without the phone’s permission', async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false });
    const r = load();
    expect(await r.syncReminders([{ identifier: 'ff-meal:x', date: '2026-12-10', at: 600, title: 't', body: 'b' }])).toBe('not-allowed');
    expect(mockNotifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('replaces its own reminders and leaves anything else alone', async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: true });
    mockNotifications.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'ff-meal:old' }, { identifier: 'something-else' },
    ]);
    const r = load();
    const result = await r.syncReminders([
      { identifier: 'ff-meal:e:around_training:1', date: '2026-12-10', at: 14 * 60, title: 'Training 16:00', body: 'b' },
    ]);
    expect(result).toBe('scheduled');
    expect(mockNotifications.cancelScheduledNotificationAsync.mock.calls).toEqual([['ff-meal:old']]);
    expect(mockNotifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const call = mockNotifications.scheduleNotificationAsync.mock.calls[0][0];
    expect(call.identifier).toBe('ff-meal:e:around_training:1');
    expect(call.trigger.type).toBe('date');
    expect(call.trigger.date.getHours()).toBe(14);
  });

  it('asks the phone only when it has not already said', async () => {
    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    const r = load();
    expect(await r.askForReminders()).toBe(false);
    expect(mockNotifications.requestPermissionsAsync).not.toHaveBeenCalled();

    mockNotifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    mockNotifications.requestPermissionsAsync.mockResolvedValue({ granted: true });
    expect(await r.askForReminders()).toBe(true);
  });
});

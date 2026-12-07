import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { ReminderSwitch } from '@/components/reminder-switch';
import { ScheduleToday } from '@/components/schedule-today';
import { ScheduleView } from '@/components/schedule-view';
import type { CalendarEvent } from '@/lib/calendar-events';
import type { MealTemplate } from '@/lib/meal-templates';
import { remindersPreference, setRemindersPreference } from '@/lib/preferences';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }) }));

const mockFetchEvents = jest.fn();
const mockAddEvents = jest.fn();
const mockDeleteEvent = jest.fn();
const mockDeleteSeriesFrom = jest.fn();
jest.mock('@/lib/calendar-events', () => ({
  ...jest.requireActual('@/lib/calendar-events'),
  fetchEvents: (...a: unknown[]) => mockFetchEvents(...a),
  addEvents: (...a: unknown[]) => mockAddEvents(...a),
  deleteEvent: (...a: unknown[]) => mockDeleteEvent(...a),
  deleteSeriesFrom: (...a: unknown[]) => mockDeleteSeriesFrom(...a),
}));

const mockFetchTemplates = jest.fn();
jest.mock('@/lib/meal-templates', () => ({
  ...jest.requireActual('@/lib/meal-templates'),
  fetchMealTemplates: () => mockFetchTemplates(),
}));

const mockSupport = jest.fn();
const mockAllowed = jest.fn();
const mockAsk = jest.fn();
const mockClear = jest.fn();
const mockSync = jest.fn();
jest.mock('@/lib/reminders', () => ({
  ...jest.requireActual('@/lib/reminders'),
  reminderSupport: () => mockSupport(),
  remindersAllowed: () => mockAllowed(),
  askForReminders: () => mockAsk(),
  clearReminders: () => mockClear(),
  syncReminders: (r: unknown) => mockSync(r),
}));

const TEMPLATES: MealTemplate[] = [
  {
    code: 'around_training', title: 'Around training', titleId: null, intro: null, introId: null, source: 's',
    steps: [
      { position: 1, timeLabel: 'PRE-TRAINING (1–2 HRS BEFORE)', timeLabelId: null, heading: null, headingId: null,
        detail: 'Best options: 1–2 pisang', detailId: null },
      { position: 2, timeLabel: 'DURING TRAINING (>60 MIN SESSIONS)', timeLabelId: null, heading: null, headingId: null,
        detail: 'Sip water.', detailId: null },
      { position: 3, timeLabel: 'POST-TRAINING (WITHIN 30 MIN)', timeLabelId: null, heading: null, headingId: null,
        detail: 'Best options: nasi + ayam', detailId: null },
    ],
  },
  {
    code: 'game_day', title: 'Game day', titleId: null, intro: null, introId: null, source: 's',
    steps: [
      { position: 1, timeLabel: 'NIGHT BEFORE', timeLabelId: null, heading: 'Carb-load dinner + 8–9 hrs sleep', headingId: null,
        detail: 'Bigger rice portion.', detailId: null },
      { position: 3, timeLabel: '1 HR BEFORE', timeLabelId: null, heading: 'Top-up snack + 500mL fluid', headingId: null,
        detail: 'Pisang.', detailId: null },
    ],
  },
];

const TODAY = '2026-12-07';
const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e', kind: 'training', date: TODAY, startsAt: 16 * 60, endsAt: 17 * 60 + 30,
  title: null, seriesId: null, owner: 'squad', ...over,
});

const SQUAD = ev({ id: 'sq', seriesId: 'series-1' });
const MINE = ev({ id: 'mine', owner: 'mine', date: '2026-12-08', startsAt: 6 * 60, endsAt: 7 * 60, title: 'Gym' });
const MATCH = ev({ id: 'match', kind: 'match', date: '2026-12-08', startsAt: 9 * 60, endsAt: null, title: 'vs Persija U16' });

beforeEach(() => {
  jest.clearAllMocks();
  mockFetchEvents.mockResolvedValue([SQUAD, MINE, MATCH]);
  mockFetchTemplates.mockResolvedValue(TEMPLATES);
  mockAddEvents.mockResolvedValue(undefined);
  mockDeleteEvent.mockResolvedValue(undefined);
  mockDeleteSeriesFrom.mockResolvedValue(undefined);
  mockSupport.mockReturnValue('ready');
  mockAllowed.mockResolvedValue(true);
  mockAsk.mockResolvedValue(true);
  mockClear.mockResolvedValue(undefined);
  mockSync.mockResolvedValue('scheduled');
});
afterEach(async () => {
  await cleanup();
});

async function athlete() {
  await render(<ScheduleView mode="athlete" owner={{ participantId: 'p1' }} today={TODAY} />);
  await screen.findByTestId('event-sq');
}

async function coach() {
  await render(<ScheduleView mode="coach" owner={{ teamId: 't1' }} today={TODAY} />);
  await screen.findByTestId('event-sq');
}

describe('the athlete’s schedule', () => {
  it('reads four weeks from today, grouped by day', async () => {
    await athlete();
    expect(mockFetchEvents).toHaveBeenCalledWith(TODAY, '2027-01-03');
    expect(screen.getByTestId(`schedule-day-${TODAY}`)).toBeTruthy();
    expect(screen.getByTestId('schedule-day-2026-12-08')).toBeTruthy();
    expect(screen.getByTestId('event-sq-time')).toHaveTextContent('16:00–17:30');
    expect(screen.getByTestId('event-match-time')).toHaveTextContent('09:00');
  });

  it('says whose each event is, and lets them change only their own', async () => {
    await athlete();
    expect(screen.getByTestId('event-sq-owner')).toHaveTextContent('Squad');
    expect(screen.getByTestId('event-mine-owner')).toHaveTextContent('Yours');
    expect(screen.queryByTestId('event-sq-remove')).toBeNull();
    expect(screen.getByTestId('event-mine-remove')).toBeTruthy();
  });

  it('opens the programme’s plan on the session’s clock', async () => {
    await athlete();
    expect(screen.queryByTestId('event-sq-plan')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('event-sq-plan-toggle')));
    expect(screen.getByTestId('event-sq-plan-clock-1')).toHaveTextContent('14:00–15:00');
    expect(screen.getByTestId('event-sq-plan-clock-3')).toHaveTextContent('17:30–18:00');
    expect(screen.getByText('Best options: 1–2 pisang')).toBeTruthy();
  });

  it('adds a session to their own diary, not the squad’s', async () => {
    await athlete();
    await act(async () => fireEvent.press(screen.getByTestId('schedule-add')));
    await act(async () => fireEvent.press(screen.getByTestId('event-form-weeks-more')));
    await act(async () => fireEvent.changeText(screen.getByTestId('event-form-name'), 'Gym'));
    await act(async () => fireEvent.press(screen.getByTestId('event-form-save')));

    expect(mockAddEvents).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'training', date: TODAY, startsAt: 960, endsAt: 1050, title: 'Gym', weeks: 2 }),
      { participantId: 'p1' }
    );
    await waitFor(() => expect(screen.queryByTestId('event-form')).toBeNull());
    expect(mockFetchEvents).toHaveBeenCalledTimes(2);
  });

  it('keeps the form open and says why when the save is refused', async () => {
    mockAddEvents.mockRejectedValueOnce(new Error('new row violates row-level security policy'));
    await athlete();
    await act(async () => fireEvent.press(screen.getByTestId('schedule-add')));
    await act(async () => fireEvent.press(screen.getByTestId('event-form-save')));
    expect(screen.getByTestId('event-form')).toBeTruthy();
    expect(screen.getByTestId('event-form-problem')).toBeTruthy();
  });

  it('offers meal reminders', async () => {
    await athlete();
    expect(screen.getByTestId('reminders')).toBeTruthy();
  });

  it('shows an empty calendar as empty', async () => {
    mockFetchEvents.mockResolvedValue([]);
    await render(<ScheduleView mode="athlete" owner={{ participantId: 'p1' }} today={TODAY} />);
    expect(await screen.findByTestId('schedule-empty')).toBeTruthy();
  });

  it('says when the calendar could not be read', async () => {
    mockFetchEvents.mockRejectedValue(new Error('offline'));
    await render(<ScheduleView mode="athlete" owner={{ participantId: 'p1' }} today={TODAY} />);
    expect(await screen.findByTestId('schedule-error')).toHaveTextContent(/offline/);
  });
});

describe('the coach’s schedule', () => {
  it('edits the squad’s events and offers no reminders', async () => {
    mockFetchEvents.mockResolvedValue([SQUAD, MATCH]);
    await coach();
    expect(screen.getByTestId('event-sq-remove')).toBeTruthy();
    expect(screen.getByTestId('event-sq-remove-series')).toBeTruthy();
    expect(screen.queryByTestId('reminders')).toBeNull();
  });

  it('removes one session, or the rest of its series', async () => {
    mockFetchEvents.mockResolvedValue([SQUAD]);
    await coach();
    await act(async () => fireEvent.press(screen.getByTestId('event-sq-remove')));
    expect(mockDeleteEvent).toHaveBeenCalledWith('sq');
    await act(async () => fireEvent.press(screen.getByTestId('event-sq-remove-series')));
    expect(mockDeleteSeriesFrom).toHaveBeenCalledWith('series-1', TODAY);
  });

  it('puts what it adds on the team', async () => {
    mockFetchEvents.mockResolvedValue([SQUAD]);
    await coach();
    await act(async () => fireEvent.press(screen.getByTestId('schedule-add')));
    await act(async () => fireEvent.press(screen.getByTestId('event-form-kind-match')));
    await act(async () => fireEvent.press(screen.getByTestId('event-form-save')));
    expect(mockAddEvents).toHaveBeenCalledWith(expect.objectContaining({ kind: 'match' }), { teamId: 't1' });
  });

  it('says when a removal is refused', async () => {
    mockFetchEvents.mockResolvedValue([SQUAD]);
    mockDeleteEvent.mockRejectedValueOnce(new Error('nope'));
    await coach();
    await act(async () => fireEvent.press(screen.getByTestId('event-sq-remove')));
    expect(screen.getByTestId('schedule-action-error')).toHaveTextContent('nope');
  });
});

describe('Today’s plan card', () => {
  it('takes no space on a day with no session and no match tomorrow', async () => {
    mockFetchEvents.mockResolvedValue([ev({ date: '2026-12-20' })]);
    await render(<ScheduleToday today={TODAY} />);
    await waitFor(() => expect(mockFetchTemplates).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByTestId('schedule-today')).toBeNull();
  });

  it('shows today’s session, tomorrow’s match, and the plan on the clock a tap away', async () => {
    await render(<ScheduleToday today={TODAY} />);
    expect(await screen.findByTestId('schedule-today')).toBeTruthy();
    expect(screen.getByTestId('schedule-today-event-sq')).toHaveTextContent(/Training.*16:00/);
    expect(screen.getByTestId('schedule-today-event-match')).toHaveTextContent(/09:00/);
    // Not the athlete's own gym session tomorrow: only a match has a night before.
    expect(screen.queryByTestId('schedule-today-event-mine')).toBeNull();
    expect(screen.queryByTestId('schedule-today-plan')).toBeNull();
    await fireEvent.press(screen.getByTestId('schedule-today-toggle'));
    expect(screen.getByTestId('schedule-today-plan-clock-1')).toBeTruthy();
    expect(screen.getByText('Carb-load dinner + 8–9 hrs sleep')).toBeTruthy();
  });

  it('opens the schedule', async () => {
    await render(<ScheduleToday today={TODAY} />);
    await act(async () => fireEvent.press(await screen.findByTestId('schedule-today-open')));
    expect(mockPush).toHaveBeenCalledWith('/schedule');
  });

  it('keeps the phone’s reminders in step, only when they are on', async () => {
    await render(<ScheduleToday today={TODAY} />);
    await screen.findByTestId('schedule-today');
    expect(mockSync).not.toHaveBeenCalled();
    await cleanup();

    await act(async () => setRemindersPreference('on'));
    await render(<ScheduleToday today={TODAY} />);
    await screen.findByTestId('schedule-today');
    await waitFor(() => expect(mockSync).toHaveBeenCalled());
  });

  it('is silent when the calendar cannot be read', async () => {
    mockFetchEvents.mockRejectedValue(new Error('offline'));
    await render(<ScheduleToday today={TODAY} />);
    await act(async () => {});
    expect(screen.queryByTestId('schedule-today')).toBeNull();
  });
});

describe('the reminder switch', () => {
  it('starts off, and asks the phone only when turned on', async () => {
    await render(<ReminderSwitch />);
    const toggle = screen.getByTestId('reminders-toggle');
    expect(toggle.props.accessibilityState.checked).toBe(false);
    expect(mockAsk).not.toHaveBeenCalled();

    await act(async () => fireEvent.press(toggle));
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(remindersPreference()).toBe('on');
    expect(screen.getByTestId('reminders-toggle').props.accessibilityState.checked).toBe(true);
  });

  it('stays off and says how to allow them when the phone says no', async () => {
    mockAsk.mockResolvedValue(false);
    await render(<ReminderSwitch />);
    await act(async () => fireEvent.press(screen.getByTestId('reminders-toggle')));
    expect(remindersPreference()).toBe('off');
    expect(screen.getByTestId('reminders-denied')).toBeTruthy();
  });

  it('clears the phone’s reminders when turned off', async () => {
    await act(async () => setRemindersPreference('on'));
    await render(<ReminderSwitch />);
    await act(async () => fireEvent.press(screen.getByTestId('reminders-toggle')));
    expect(remindersPreference()).toBe('off');
    expect(mockClear).toHaveBeenCalledTimes(1);
  });

  it('notices when the phone’s settings took the permission back', async () => {
    mockAllowed.mockResolvedValue(false);
    await act(async () => setRemindersPreference('on'));
    await render(<ReminderSwitch />);
    expect(await screen.findByTestId('reminders-denied')).toBeTruthy();
  });

  it('offers no switch in a browser, and says the plan is still on screen', async () => {
    mockSupport.mockReturnValue('web');
    await render(<ReminderSwitch />);
    expect(screen.queryByTestId('reminders-toggle')).toBeNull();
    expect(screen.getByTestId('reminders-detail')).toHaveTextContent(/phone app/);
  });

  it('asks for the new app on a phone whose APK predates reminders', async () => {
    mockSupport.mockReturnValue('needs-update');
    await render(<ReminderSwitch />);
    expect(screen.queryByTestId('reminders-toggle')).toBeNull();
    expect(screen.getByTestId('reminders-detail')).toHaveTextContent(/newest Fuel Factor app/);
  });
});

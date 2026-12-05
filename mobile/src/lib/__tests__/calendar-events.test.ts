import {
  MAX_WEEKS,
  addEvents,
  byTime,
  deleteEvent,
  deleteSeriesFrom,
  draftProblem,
  eventOf,
  fetchEvents,
  rowsFor,
  type EventDraft,
} from '@/lib/calendar-events';
import type { Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));
const mockFrom = supabase.from as unknown as jest.Mock;

const draft = (over: Partial<EventDraft> = {}): EventDraft => ({
  kind: 'training',
  date: '2026-12-08',
  startsAt: 16 * 60,
  endsAt: 17 * 60 + 30,
  title: '',
  weeks: 1,
  ...over,
});

// Loosely typed on purpose: some tests hand it a row the database would refuse.
const row = (over: Record<string, unknown> = {}) =>
  ({
    id: 'e1', team_id: 't1', participant_id: null, kind: 'training', event_date: '2026-12-08',
    starts_at: '16:00:00', ends_at: '17:30:00', title: null, series_id: null,
    created_at: '', updated_at: '', ...over,
  }) as Tables<'calendar_events'>;

beforeEach(() => jest.clearAllMocks());

describe('draftProblem', () => {
  it('passes a session with a start and an end after it', () => {
    expect(draftProblem(draft())).toBeNull();
    expect(draftProblem(draft({ endsAt: null }))).toBeNull();
  });

  it('refuses what the table would refuse', () => {
    expect(draftProblem(draft({ endsAt: 16 * 60 }))).toBe('end-before-start');
    expect(draftProblem(draft({ title: 'x'.repeat(81) }))).toBe('title-too-long');
    expect(draftProblem(draft({ weeks: 0 }))).toBe('weeks');
    expect(draftProblem(draft({ weeks: MAX_WEEKS + 1 }))).toBe('weeks');
  });
});

describe('rowsFor', () => {
  it('puts a one-off on the coach’s team, with no series', () => {
    expect(rowsFor(draft({ title: '  vs Persija U16 ' }), { teamId: 't1' })).toEqual([
      {
        team_id: 't1', kind: 'training', event_date: '2026-12-08', starts_at: '16:00:00',
        ends_at: '17:30:00', title: 'vs Persija U16', series_id: null,
      },
    ]);
  });

  it('repeats on the same weekday, one series, on the athlete’s own calendar', () => {
    const rows = rowsFor(draft({ weeks: 3, endsAt: null }), { participantId: 'p1' }, 's1');
    expect(rows.map((r) => r.event_date)).toEqual(['2026-12-08', '2026-12-15', '2026-12-22']);
    expect(new Set(rows.map((r) => r.series_id))).toEqual(new Set(['s1']));
    for (const r of rows) {
      expect(r.participant_id).toBe('p1');
      expect('team_id' in r).toBe(false);
      expect(r.ends_at).toBeNull();
    }
  });

  it('crosses a month end on the right day', () => {
    expect(rowsFor(draft({ date: '2026-12-29', weeks: 2 }), { teamId: 't' }).map((r) => r.event_date)).toEqual([
      '2026-12-29', '2027-01-05',
    ]);
  });

  it('keeps an empty name empty rather than blank', () => {
    expect(rowsFor(draft({ title: '   ' }), { teamId: 't' })[0].title).toBeNull();
  });
});

describe('eventOf', () => {
  it('reads a squad row and an athlete’s own', () => {
    expect(eventOf(row())).toEqual({
      id: 'e1', kind: 'training', date: '2026-12-08', startsAt: 960, endsAt: 1050,
      title: null, seriesId: null, owner: 'squad',
    });
    expect(eventOf(row({ team_id: null, participant_id: 'p1', ends_at: null }))).toMatchObject({
      owner: 'mine', endsAt: null,
    });
  });

  it('leaves out a row it cannot read rather than guess', () => {
    expect(eventOf(row({ starts_at: 'soon' }))).toBeNull();
    expect(eventOf(row({ kind: 'rest' }))).toBeNull();
  });
});

describe('byTime', () => {
  it('sorts by day, then start', () => {
    const a = eventOf(row({ id: 'a', event_date: '2026-12-09', starts_at: '07:00:00' }))!;
    const b = eventOf(row({ id: 'b', event_date: '2026-12-08', starts_at: '18:00:00' }))!;
    const c = eventOf(row({ id: 'c', event_date: '2026-12-08', starts_at: '06:00:00' }))!;
    expect([a, b, c].sort(byTime).map((e) => e.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('the database calls', () => {
  it('reads the range and leaves who-sees-what to row level security', async () => {
    const query: Record<string, jest.Mock> = {};
    for (const name of ['select', 'gte', 'lte', 'order']) query[name] = jest.fn(() => query);
    let orders = 0;
    query.order = jest.fn(() => (++orders === 2 ? Promise.resolve({ data: [row()], error: null }) : query));
    mockFrom.mockReturnValue(query);

    const events = await fetchEvents('2026-12-08', '2027-01-04');
    expect(mockFrom).toHaveBeenCalledWith('calendar_events');
    expect(query.gte).toHaveBeenCalledWith('event_date', '2026-12-08');
    expect(query.lte).toHaveBeenCalledWith('event_date', '2027-01-04');
    expect(query.eq).toBeUndefined();
    expect(events.map((e) => e.id)).toEqual(['e1']);
  });

  it('refuses a bad draft before asking the database', async () => {
    await expect(addEvents(draft({ endsAt: 60 }), { teamId: 't' })).rejects.toThrow('end-before-start');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('inserts every week of a repeat in one call', async () => {
    const insert = jest.fn().mockResolvedValue({ error: null });
    mockFrom.mockReturnValue({ insert });
    await addEvents(draft({ weeks: 4 }), { teamId: 't' });
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).toHaveLength(4);
  });

  it('takes off one event, or a series from a day on', async () => {
    const chain: Record<string, jest.Mock> = {};
    chain.delete = jest.fn(() => chain);
    chain.eq = jest.fn(() => chain);
    chain.gte = jest.fn(() => Promise.resolve({ error: null }));
    mockFrom.mockReturnValue(chain);

    await deleteSeriesFrom('s1', '2026-12-15');
    expect(chain.eq).toHaveBeenCalledWith('series_id', 's1');
    expect(chain.gte).toHaveBeenCalledWith('event_date', '2026-12-15');

    chain.eq = jest.fn(() => Promise.resolve({ error: null }));
    await deleteEvent('e1');
    expect(chain.eq).toHaveBeenCalledWith('id', 'e1');
  });

  it('reports a refusal as a sentence', async () => {
    mockFrom.mockReturnValue({ insert: jest.fn().mockResolvedValue({ error: { message: 'new row violates row-level security policy' } }) });
    await expect(addEvents(draft(), { teamId: 'not-mine' })).rejects.toThrow(/row-level security/);
  });
});

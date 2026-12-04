import {
  altitude,
  fetchMyFuel,
  fetchTeamFuel,
  FUEL_MAX,
  fuelOf,
  highest,
  rankFuel,
  stageOf,
  type FuelRow,
} from '@/lib/fuel';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: jest.fn() },
}));

const mockRpc = supabase.rpc as unknown as jest.Mock;

function athlete(name: string, weeks: number, goals: number, reflected = false, isMe = false): FuelRow {
  return { participantCode: name.slice(0, 2).toUpperCase(), name, weeks, goals, reflected, isMe };
}

/** What `.rpc(...).returns()` resolves to. */
function rpcReturns(data: unknown, error: unknown = null) {
  mockRpc.mockReturnValue({ returns: () => Promise.resolve({ data, error }) });
}

beforeEach(() => jest.clearAllMocks());

describe('fuelOf', () => {
  it('is one load per week checked in, per challenge done and for the reflection', () => {
    expect(fuelOf({ weeks: 2, goals: 3, reflected: false })).toBe(5);
    expect(fuelOf({ weeks: 4, goals: 4, reflected: true })).toBe(FUEL_MAX);
  });

  it('is nine at most, so orbit is a full programme and nothing past it', () => {
    expect(FUEL_MAX).toBe(9);
    expect(fuelOf({ weeks: 7, goals: 12, reflected: true })).toBe(9);
  });

  it('never goes below an empty tank', () => {
    expect(fuelOf({ weeks: -1, goals: 0, reflected: false })).toBe(0);
  });
});

describe('altitude', () => {
  it('runs from the pad at 0 to orbit at 1', () => {
    expect(altitude(0)).toBe(0);
    expect(altitude(FUEL_MAX)).toBe(1);
    expect(altitude(3)).toBeCloseTo(1 / 3);
    expect(altitude(20)).toBe(1);
  });
});

describe('rankFuel', () => {
  it('puts the fullest tank first', () => {
    const ranked = rankFuel([athlete('Jacob', 1, 0), athlete('Jeongho', 3, 3), athlete('Theo', 2, 2)]);
    expect(ranked.map((r) => r.name)).toEqual(['Jeongho', 'Theo', 'Jacob']);
    expect(ranked.map((r) => r.fuel)).toEqual([6, 4, 1]);
    expect(ranked.map((r) => r.position)).toEqual([1, 2, 3]);
  });

  it('shares a position on equal fuel, and the next one skips', () => {
    const ranked = rankFuel([
      athlete('Theo', 2, 2),
      athlete('Jacob', 3, 1),
      athlete('Jeongho', 4, 4, true),
      athlete('Budi', 1, 0),
    ]);
    expect(ranked.map((r) => [r.name, r.position])).toEqual([
      ['Jeongho', 1],
      ['Jacob', 2],
      ['Theo', 2],
      ['Budi', 4],
    ]);
  });
});

describe('highest', () => {
  it('names the leader', () => {
    expect(highest(rankFuel([athlete('Jacob', 1, 0), athlete('Theo', 2, 2)]))).toEqual(['Theo']);
  });

  it('shares a shared lead', () => {
    expect(highest(rankFuel([athlete('Theo', 2, 2), athlete('Jacob', 3, 1)]))).toEqual([
      'Jacob',
      'Theo',
    ]);
  });

  it('crowns nobody while every rocket is on the pad', () => {
    expect(highest(rankFuel([athlete('Theo', 0, 0), athlete('Jacob', 0, 0)]))).toEqual([]);
    expect(highest([])).toEqual([]);
  });
});

describe('stageOf', () => {
  it('climbs through five stages, with orbit only on a full tank', () => {
    expect([0, 1, 2, 3, 5, 6, 8, 9].map(stageOf)).toEqual([
      'pad',
      'liftoff',
      'liftoff',
      'clouds',
      'clouds',
      'space',
      'space',
      'orbit',
    ]);
  });
});

describe('fetchTeamFuel', () => {
  it('asks the database for the counts, bounded by today, and ranks them', async () => {
    rpcReturns([
      { participant_code: 'JA-01', name: 'Jacob', weeks: 1, goals: 1, reflected: false, is_me: false },
      { participant_code: 'T-01', name: 'Theo', weeks: 3, goals: 2, reflected: false, is_me: true },
    ]);
    const rows = await fetchTeamFuel('2026-12-04');
    expect(mockRpc).toHaveBeenCalledWith('team_fuel', { p_today: '2026-12-04' });
    expect(rows.map((r) => [r.participantCode, r.fuel, r.position, r.isMe])).toEqual([
      ['T-01', 5, 1, true],
      ['JA-01', 2, 2, false],
    ]);
  });

  it('passes a refusal on', async () => {
    rpcReturns(null, { message: 'permission denied for function team_fuel' });
    await expect(fetchTeamFuel('2026-12-04')).rejects.toThrow(/permission denied/);
  });

  it('is an empty race for an account on no squad', async () => {
    rpcReturns([]);
    await expect(fetchTeamFuel('2026-12-04')).resolves.toEqual([]);
  });
});

describe('fetchMyFuel', () => {
  it('is the athlete’s own tank', async () => {
    rpcReturns([
      { participant_code: 'JA-01', name: 'Jacob', weeks: 4, goals: 4, reflected: true, is_me: false },
      { participant_code: 'T-01', name: 'Theo', weeks: 1, goals: 2, reflected: false, is_me: true },
    ]);
    await expect(fetchMyFuel('2026-12-04')).resolves.toBe(3);
  });

  it('is null for an account with no rocket', async () => {
    rpcReturns([]);
    await expect(fetchMyFuel('2026-12-04')).resolves.toBeNull();
  });
});

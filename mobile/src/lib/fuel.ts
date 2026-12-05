import { asError } from './errors';
import { supabase } from './supabase';

/**
 * The rocket race.
 *
 * Theo, 3 December 2026: "Can you please add a rocket animation. Every time
 * you complete a week or reflection or goal you add fuel to the rocket,
 * making it blast higher. That can be the way of seeing who is the best."
 *
 * One load of fuel for each thing finished:
 *
 *   * a week's Sunday check-in handed in, up to four;
 *   * a week's challenge marked done, once per week however many days were
 *     ticked (the rule the Challenger badges use), up to four;
 *   * the end-of-programme reflection, one.
 *
 * Nine loads is orbit. Every load is something the athlete *did* -- never
 * what they ate, never a measurement -- so the squad can be ranked by it
 * without ranking 14 year olds on their food or their bodies, which the
 * leaderboard's rule forbids.
 */

export const WEEKS = 4;
export const GOALS = 4;
export const REFLECTIONS = 1;

/** A full rocket: every week, every challenge and the reflection. */
export const FUEL_MAX = WEEKS + GOALS + REFLECTIONS;

/** One athlete's fuel, as `team_fuel` returns it. */
export type FuelRow = {
  participantCode: string;
  name: string;
  /** Weeks whose Sunday check-in is in. */
  weeks: number;
  /** Weeks whose challenge was marked done at least once. */
  goals: number;
  reflected: boolean;
  /** The athlete this device holds. */
  isMe: boolean;
};

export type RankedFuel = FuelRow & {
  fuel: number;
  /**
   * Competition ranking, the leaderboard's rule: equal fuel shares a
   * position and the next one skips. Nobody is put above a teammate by a
   * tiebreak the app made up.
   */
  position: number;
};

/** Loads of fuel, each source capped at what the programme has of it. */
export function fuelOf(row: Pick<FuelRow, 'weeks' | 'goals' | 'reflected'>): number {
  const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.floor(n)));
  return clamp(row.weeks, WEEKS) + clamp(row.goals, GOALS) + (row.reflected ? REFLECTIONS : 0);
}

/** How far up the sky a rocket is, from 0 on the pad to 1 in orbit. */
export function altitude(fuel: number): number {
  return Math.max(0, Math.min(1, fuel / FUEL_MAX));
}

/** Highest rocket first. The name orders ties on screen and nothing more. */
export function rankFuel(rows: FuelRow[]): RankedFuel[] {
  const withFuel = rows
    .map((row) => ({ ...row, fuel: fuelOf(row) }))
    .sort((a, b) => b.fuel - a.fuel || a.name.localeCompare(b.name));

  let position = 0;
  let previous: number | null = null;
  return withFuel.map((row, i) => {
    if (previous === null || row.fuel !== previous) {
      position = i + 1;
      previous = row.fuel;
    }
    return { ...row, position };
  });
}

/**
 * Whose rocket is highest. Nobody leads on an empty tank, and a shared lead
 * is shared -- the same rule as the week's MVP.
 */
export function highest(rows: RankedFuel[]): string[] {
  const best = Math.max(0, ...rows.map((r) => r.fuel));
  if (best === 0) return [];
  return rows
    .filter((r) => r.fuel === best)
    .map((r) => r.name)
    .sort((a, b) => a.localeCompare(b));
}

/**
 * The stage a rocket has reached, for the line under it.
 *
 * Five stages over nine loads, so every stage takes something to reach and
 * the last one is only a full tank.
 */
export type Stage = 'pad' | 'liftoff' | 'clouds' | 'space' | 'orbit';

export function stageOf(fuel: number): Stage {
  if (fuel <= 0) return 'pad';
  if (fuel <= 2) return 'liftoff';
  if (fuel <= 5) return 'clouds';
  if (fuel < FUEL_MAX) return 'space';
  return 'orbit';
}

type FuelRpcRow = {
  participant_code: string;
  name: string;
  weeks: number;
  goals: number;
  reflected: boolean;
  is_me: boolean;
};

/**
 * The squad's fuel, highest first.
 *
 * From an RPC for the reason the leaderboard is: an athlete cannot read a
 * teammate's check-ins, challenges or reflection, and should not. The
 * database counts them and returns the counts alone. `today` bounds the
 * challenge ticks, so the time machine and the board agree.
 */
export async function fetchTeamFuel(today: string): Promise<RankedFuel[]> {
  const { data, error } = await supabase
    .rpc('team_fuel', { p_today: today })
    .returns<FuelRpcRow[]>();
  if (error) throw asError(error);
  return rankFuel(
    (data ?? []).map((r) => ({
      participantCode: r.participant_code,
      name: r.name,
      weeks: r.weeks,
      goals: r.goals,
      reflected: r.reflected,
      isMe: r.is_me,
    }))
  );
}

/** This athlete's own fuel, or null for an account on no squad. */
export async function fetchMyFuel(today: string): Promise<number | null> {
  const mine = (await fetchTeamFuel(today)).find((r) => r.isMe);
  return mine ? mine.fuel : null;
}

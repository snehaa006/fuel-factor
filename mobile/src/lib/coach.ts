import { asError, messageOf } from './errors';
import { fetchSquadGuardianConsents, type ConsentStatus } from './guardian-consent';
import { supabase } from './supabase';
import { carbBand, positionInBand, type BandPosition } from './targets';
import type { Enums } from './database.types';
import type { IsoDate } from './streak';

/**
 * The coach dashboard.
 *
 * The B2B half of the pitch: a roster, who logged today, how often breakfast
 * happened, where the days landed against the deck's carbohydrate band, and
 * two flags. It is a read-only view assembled from rows a coach may already
 * see -- the policies have said "a coach sees their team's rows" since the
 * first migration, so this needs no function of its own, unlike the
 * leaderboard.
 *
 * **Both flags are the programme's thresholds, not the app's.** Under-fuelling
 * is three days running below the band in `targets.ts`, which is the Week 1
 * deck's own 5-7 and 3-4 g/kg; dehydrated is a urine reading of 5 or worse,
 * which is the threshold the seeded `urine_five_or_worse` rule already fires
 * on and which the tracker's own scale calls act now. The app supplies the
 * counting and nothing else.
 *
 * A coach never sees a challenge photo. The storage policies grant them no
 * access and four tests assert it; a tick on a log is what this screen is for.
 */

/** Days running below the band before an athlete is flagged. */
export const UNDER_FUELLING_DAYS = 3;

/**
 * The clinical safeguards (4 December 2026). Both are coach-only: nothing an
 * athlete sees reads them, and a test holds the athlete's screens to that.
 *
 * - **Low logged intake.** "If daily intake falls below ~1,200 kcal, flag to
 *   the coach dashboard only -- not to the athlete." Read off the logged
 *   foods' kcal. A day is judged only once it is over, with breakfast, lunch
 *   and dinner each logged and every item carrying a kcal figure: a day with
 *   only a breakfast written in is a gap in the log, not a 400 kcal day, and
 *   flagging it would put a clinical-sounding word on a child who forgot to
 *   log lunch. The threshold is theirs; that reading of "a day" is mine.
 * - **Low energy.** "If low energy is logged 3+ consecutive days, coach gets
 *   an alert to consult a dietitian." Low is the workbook's own lowest band,
 *   1-3 ("Exhausted / No focus / Barely functional"), on either of the two
 *   energy ratings. Consecutive is counted in check-ins that carry an energy
 *   rating, like the under-fuelling flag: a day with no rating is not
 *   evidence either way. Any such run inside the window raises it, not only
 *   the latest days, because the ask is a consultation, not a live status.
 */
export const LOW_INTAKE_KCAL = 1200;
export const LOW_ENERGY_DAYS = 3;
/** The top of the workbook's lowest rating band (1-3). */
export const LOW_ENERGY_AT_OR_BELOW = 3;

/** The urine reading the programme's own rule already treats as act now. */
export const DEHYDRATED_AT = 5;

export type FlagCode = 'under_fuelling' | 'dehydrated' | 'low_intake' | 'low_energy';

export type Flag = {
  code: FlagCode;
  /** What the coach reads, in English. States the threshold, so it is checkable. */
  detail: string;
  /** The reading behind a hydration flag, so the screen can say it in either language. */
  reading?: number;
  /** How many days or check-ins a safeguard flag counted. */
  days?: number;
  /** The most recent day behind it. */
  latest?: string;
};

export type DayRollUp = {
  date: IsoDate;
  breakfast: boolean;
  urineColour: number | null;
  dayType: Enums<'day_type'> | null;
  /** Carbohydrate from the items that carry a figure. Null when none were logged. */
  carbsEaten: number | null;
  /** Where the day landed, or null when no band could be computed for it. */
  position: BandPosition | null;
  /**
   * Logged kcal for a day that can be judged against LOW_INTAKE_KCAL, or null
   * when it cannot (not over yet, a main meal unlogged, an item with no kcal).
   * Coach only.
   */
  kcalEaten?: number | null;
  /** Whether an energy rating was in the lowest band; null when none was given. */
  lowEnergy?: boolean | null;
};

export type CoachAthlete = {
  participantId: string;
  name: string;
  /** Needed for the band, and shown nowhere. */
  weightKg: number | null;
  days: DayRollUp[];
  loggedToday: boolean;
  daysLogged: number;
  breakfastDays: number;
  /** Days that landed inside the deck's band, and days that could be judged at all. */
  insideBand: number;
  daysWithBand: number;
  flags: Flag[];
  /** The parent or guardian's consent in the app. */
  consent?: ConsentStatus;
};

/** An athlete whose parent withdrew consent: the database no longer shows their data. */
export type WithdrawnAthlete = { participantId: string; name: string; withdrawnAt: string };

export type CoachView = {
  teamName: string | null;
  /** The squad's join code, for the copy button. Null if it did not load. */
  joinCode: string | null;
  athletes: CoachAthlete[];
  /** How many of the squad logged today. The number a coach opens this for. */
  loggedToday: number;
  windowDays: number;
  /** The programme's last day once it is over; the view then ends there. */
  endedOn?: string | null;
  startsOn?: string | null;
  /** Listed by name only, so a coach knows why they are gone from the roster. */
  withdrawn?: WithdrawnAthlete[];
};

/**
 * Three days running below the band, counting back from the most recent day.
 *
 * Consecutive in recorded days rather than in calendar days: a day with
 * nothing logged is not evidence of under-fuelling, it is evidence of not
 * logging, and the two must not be conflated into a clinical-sounding flag.
 */
export function underFuelling(days: DayRollUp[]): boolean {
  const judged = days.filter((d) => d.position !== null);
  if (judged.length < UNDER_FUELLING_DAYS) return false;
  return judged
    .slice(-UNDER_FUELLING_DAYS)
    .every((d) => d.position === 'below');
}

/** The most recent reading there is, or null when none was taken. */
export function latestUrine(days: DayRollUp[]): number | null {
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if (days[i].urineColour !== null) return days[i].urineColour;
  }
  return null;
}

/** Judged days under the threshold, oldest first. */
export function lowIntakeDays(days: DayRollUp[]): DayRollUp[] {
  return days.filter(
    (d) => d.kcalEaten !== null && d.kcalEaten !== undefined && d.kcalEaten < LOW_INTAKE_KCAL
  );
}

/**
 * The longest run of check-ins with energy in the lowest band, and the day it
 * ended. Check-ins with no energy rating are skipped rather than breaking it.
 */
export function longestLowEnergyRun(days: DayRollUp[]): { length: number; endedOn: string | null } {
  let best = { length: 0, endedOn: null as string | null };
  let run = 0;
  for (const d of days) {
    if (d.lowEnergy === null || d.lowEnergy === undefined) continue;
    run = d.lowEnergy ? run + 1 : 0;
    if (run > 0 && run >= best.length) best = { length: run, endedOn: d.date };
  }
  return best;
}

/** Whether a check-in's energy ratings fall in the workbook's lowest band. */
export function isLowEnergy(energyAm: number | null | undefined, energyTraining: number | null | undefined): boolean | null {
  const ratings = [energyAm, energyTraining].filter((r): r is number => r !== null && r !== undefined);
  if (ratings.length === 0) return null;
  return ratings.some((r) => r <= LOW_ENERGY_AT_OR_BELOW);
}

export function flagsFor(days: DayRollUp[]): Flag[] {
  const flags: Flag[] = [];

  if (underFuelling(days)) {
    flags.push({
      code: 'under_fuelling',
      detail: `${UNDER_FUELLING_DAYS} recorded days running below the programme's band.`,
    });
  }

  const low = lowIntakeDays(days);
  if (low.length > 0) {
    flags.push({
      code: 'low_intake',
      days: low.length,
      latest: low[low.length - 1].date,
      detail: `Under ~${LOW_INTAKE_KCAL} kcal logged on ${low.length} complete day(s). Coach only.`,
    });
  }

  const energy = longestLowEnergyRun(days);
  if (energy.length >= LOW_ENERGY_DAYS) {
    flags.push({
      code: 'low_energy',
      days: energy.length,
      latest: energy.endedOn ?? undefined,
      detail: `Energy logged at 1-${LOW_ENERGY_AT_OR_BELOW} on ${energy.length} check-ins in a row. Consult a dietitian.`,
    });
  }

  const urine = latestUrine(days);
  if (urine !== null && urine >= DEHYDRATED_AT) {
    flags.push({
      code: 'dehydrated',
      reading: urine,
      detail: `Last urine reading was ${urine}. The tracker's scale calls ${DEHYDRATED_AT} or worse act now.`,
    });
  }

  return flags;
}

type ParticipantRow = { id: string; name: string; weight_kg: number | null };

type LogRow = {
  id: string;
  participant_id: string;
  log_date: string;
  day_type: Enums<'day_type'> | null;
  breakfast: boolean;
  urine_colour: number | null;
  lunch?: boolean;
  dinner?: boolean;
  energy_am?: number | null;
  energy_training?: number | null;
};

/**
 * Carbohydrate and energy already summed per daily log, keyed by log id.
 * The kcal half is optional so a roll-up without it simply judges no day for
 * intake.
 */
export type CarbsByLog = Record<
  string,
  { grams: number; itemsWithoutFigures: number; kcal?: number; itemsWithoutKcal?: number }
>;

/**
 * Build the dashboard from the rows.
 *
 * Exported so the whole roll-up, including the flags, can be tested without a
 * network -- which matters more here than anywhere else in the app, because a
 * wrong flag on a 14-year-old is not a cosmetic bug.
 */
export function toCoachView(
  participants: ParticipantRow[],
  logs: LogRow[],
  carbs: CarbsByLog,
  today: IsoDate,
  windowDays: number,
  teamName: string | null,
  joinCode: string | null = null,
  consents: Record<string, ConsentStatus> = {}
): CoachView {
  const athletes = participants
    .map((p) => {
      const weightKg = p.weight_kg === null ? null : Number(p.weight_kg);

      const days: DayRollUp[] = logs
        .filter((l) => l.participant_id === p.id)
        .sort((a, b) => a.log_date.localeCompare(b.log_date))
        .map((l) => {
          const summed = carbs[l.id];
          const band = carbBand(weightKg, l.day_type);
          return {
            date: l.log_date,
            breakfast: l.breakfast,
            urineColour: l.urine_colour,
            dayType: l.day_type,
            carbsEaten: summed ? summed.grams : null,
            // A day is judged only when the programme's rule has something to
            // apply to and something was actually logged. No weight, no day
            // type or no food means no position -- never a silent 'below'.
            position:
              band !== null && summed !== undefined && summed.itemsWithoutFigures === 0
                ? positionInBand(summed.grams, band)
                : null,
            kcalEaten: judgedKcal(l, summed, today),
            lowEnergy: isLowEnergy(l.energy_am, l.energy_training),
          };
        });

      const withBand = days.filter((d) => d.position !== null);

      return {
        participantId: p.id,
        name: p.name,
        weightKg,
        days,
        loggedToday: days.some((d) => d.date === today),
        daysLogged: days.length,
        breakfastDays: days.filter((d) => d.breakfast).length,
        insideBand: withBand.filter((d) => d.position === 'inside').length,
        daysWithBand: withBand.length,
        flags: flagsFor(days),
        consent: consents[p.id] ?? { kind: 'missing' },
      };
    })
    // Alphabetical. A coach's roster is a list of people, not a ranking, and
    // sorting it by any figure here would make one.
    .sort((a, b) => a.name.localeCompare(b.name));

  // A withdrawn athlete's rows no longer reach a coach at all (row level
  // security), so they are named from the consent record instead of
  // silently vanishing from the roster.
  const onRoster = new Set(participants.map((p) => p.id));
  const withdrawn: WithdrawnAthlete[] = Object.entries(consents)
    .filter(([id, c]) => c.kind === 'withdrawn' && !onRoster.has(id))
    .map(([id, c]) => ({
      participantId: id,
      name: c.kind === 'withdrawn' ? c.record.athleteName : '',
      withdrawnAt: c.kind === 'withdrawn' ? (c.record.withdrawnAt ?? '') : '',
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    teamName,
    joinCode,
    athletes,
    loggedToday: athletes.filter((a) => a.loggedToday).length,
    windowDays,
    withdrawn,
  };
}

/**
 * A day's logged kcal, when the day can be judged for the low-intake flag.
 *
 * Over (before today), breakfast, lunch and dinner each logged, and every
 * item carrying a kcal figure. Anything less is a log with a gap in it.
 */
export function judgedKcal(
  log: Pick<LogRow, 'log_date' | 'breakfast' | 'lunch' | 'dinner'>,
  summed: CarbsByLog[string] | undefined,
  today: IsoDate
): number | null {
  if (log.log_date >= today) return null;
  if (!log.breakfast || !log.lunch || !log.dinner) return null;
  if (summed === undefined || summed.kcal === undefined) return null;
  if ((summed.itemsWithoutKcal ?? 0) > 0) return null;
  return Math.round(summed.kcal);
}

export class CoachError extends Error {}

/** Join a team as its coach. The code is not the athletes' join code. */
export async function claimCoach(coachCode: string): Promise<string> {
  const { data, error } = await supabase.rpc('claim_coach', { p_coach_code: coachCode });
  // The function raises with a sentence meant to be read.
  if (error) throw new CoachError(messageOf(error));
  return data as string;
}

/** Whether this device is a coach of anything. */
export async function isCoach(): Promise<boolean> {
  const { data, error } = await supabase
    .from('team_members')
    .select('role')
    .eq('role', 'coach')
    .limit(1)
    .maybeSingle();

  if (error) throw asError(error);
  return data !== null;
}

export async function fetchCoachView(
  today: IsoDate,
  since: IsoDate,
  windowDays: number
): Promise<CoachView> {
  const [team, participants, logs, consents] = await Promise.all([
    supabase.from('teams').select('name, join_code').limit(1).maybeSingle(),
    // Row level security answers "whose athletes": a coach reads their team's
    // participants and nobody else's.
    supabase.from('participants').select('id, name, weight_kg').order('name'),
    supabase
      .from('daily_logs')
      .select(
        'id, participant_id, log_date, day_type, breakfast, lunch, dinner, urine_colour, energy_am, energy_training'
      )
      .gte('log_date', since)
      .lte('log_date', today)
      .returns<LogRow[]>(),
    fetchSquadGuardianConsents(),
  ]);

  if (team.error) throw asError(team.error);
  if (participants.error) throw asError(participants.error);
  if (logs.error) throw asError(logs.error);

  const logIds = (logs.data ?? []).map((l) => l.id);
  const carbs = logIds.length > 0 ? await fetchCarbs(logIds) : {};

  return toCoachView(
    participants.data ?? [],
    logs.data ?? [],
    carbs,
    today,
    windowDays,
    team.data?.name ?? null,
    team.data?.join_code ?? null,
    consents
  );
}

type ItemRow = {
  daily_log_id: string;
  quantity: number;
  food_portions: { carbs_g: number | null; kcal: number | null } | null;
};

/**
 * Carbohydrate per daily log.
 *
 * Items whose portion carries no figure are counted rather than treated as
 * zero, and a day holding one is left unjudged above. Treating unknown as
 * zero here would manufacture an under-fuelling flag out of a gap in the food
 * database.
 */
export async function fetchCarbs(logIds: string[]): Promise<CarbsByLog> {
  const { data, error } = await supabase
    .from('log_items')
    .select('daily_log_id, quantity, food_portions(carbs_g, kcal)')
    .in('daily_log_id', logIds)
    .returns<ItemRow[]>();

  if (error) throw asError(error);

  const byLog: CarbsByLog = {};
  for (const row of data ?? []) {
    const entry = (byLog[row.daily_log_id] ??= {
      grams: 0,
      itemsWithoutFigures: 0,
      kcal: 0,
      itemsWithoutKcal: 0,
    });
    const perPortion = row.food_portions?.carbs_g;
    if (perPortion === null || perPortion === undefined) {
      entry.itemsWithoutFigures += 1;
    } else {
      entry.grams += Number(perPortion) * Number(row.quantity);
    }
    // The same rule for energy: an item with no kcal figure leaves the day
    // unjudged rather than counting as nothing.
    const kcal = row.food_portions?.kcal;
    if (kcal === null || kcal === undefined) {
      entry.itemsWithoutKcal = (entry.itemsWithoutKcal ?? 0) + 1;
    } else {
      entry.kcal = (entry.kcal ?? 0) + Number(kcal) * Number(row.quantity);
    }
  }
  return byLog;
}

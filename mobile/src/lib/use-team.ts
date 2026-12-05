import { useEffect, useState } from 'react';

import { award, fetchBadges, fetchStats, type EarnedBadge } from './badges';
import { messageOf } from './errors';
import { fetchTeamFuel, type RankedFuel } from './fuel';
import { fetchLeaderboard, fetchMvp, MONTH_DAYS, type Leaderboard } from './team';
import { loggingAsOf } from './programme';
import { fetchProgrammeStart } from './programme-start';
import { todayIso } from './today';

export type TeamView = {
  week: Leaderboard;
  /** Who leads the last thirty days. Same rule as the week's: shared is shared. */
  monthMvp: string[];
  /** The athlete's own badges, earned and not. */
  badges: EarnedBadge[];
  /**
   * The rocket race, highest first, or null when it could not be read. Null
   * hides the race rather than failing the screen: the leaderboard is the
   * older and steadier of the two, and a phone that has the race before the
   * database has `team_fuel` must still show it.
   */
  fuel: RankedFuel[] | null;
};

export type TeamState =
  | { status: 'loading' }
  | { status: 'ready'; view: TeamView }
  | { status: 'error'; message: string };

export function useTeam(): TeamState {
  // The fixture is known at first render, so it is the initial state rather
  // than something an effect sets afterwards, which would cost a render and a
  // flash of the spinner for data already in hand.
  const [state, setState] = useState<TeamState>({ status: 'loading' });

  useEffect(() => {
    let active = true;

    // Five independent reads. The badges are the athlete's own rows and need
    // no function; only the two boards do. The boards end on the programme's
    // last day once the four weeks are over.
    fetchProgrammeStart()
      .then((startsOn) => {
        const today = loggingAsOf(todayIso(), startsOn);
        return Promise.all([
          fetchLeaderboard(today),
          fetchMvp(today, MONTH_DAYS),
          fetchBadges(),
          fetchStats(today),
          fetchTeamFuel(today).catch(() => null),
        ]);
      })
      .then(([week, monthMvp, badges, stats, fuel]) => {
        if (!active) return;
        setState({
          status: 'ready',
          view: { week, monthMvp, badges: award(badges, stats), fuel },
        });
      })
      .catch((error) => active && setState({ status: 'error', message: messageOf(error) }));

    return () => {
      active = false;
    };
  }, []);

  return state;
}

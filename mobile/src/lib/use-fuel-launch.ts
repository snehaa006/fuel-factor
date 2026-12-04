import { useEffect, useRef, useState } from 'react';

import { fetchMyFuel } from './fuel';
import { todayIso } from './today';

/** What fuelled the rocket: Theo's three -- a week, a goal, the reflection. */
export type FuelReason = 'week' | 'goal' | 'reflection';

/** A launch to show: the rocket went from `from` loads of fuel to `to`. */
export type FuelLaunch = { reason: FuelReason; from: number; to: number };

export type FuelLauncher = {
  /** The launch to draw, or null. */
  launch: FuelLaunch | null;
  /**
   * Call after a save that may have fuelled the rocket. Shows a launch only
   * if the tank really did go up: editing a week already checked in, or
   * ticking a challenge already done once, adds nothing and launches nothing.
   */
  check: (reason: FuelReason) => Promise<void>;
  /** Put the launch away. */
  dismiss: () => void;
};

/**
 * The rocket launch that follows a finished week, challenge or reflection.
 *
 * The tank is read once when the screen opens and again after the save, and
 * the launch is the difference. Counting it here rather than assuming "a save
 * is +1" is what keeps an edited check-in from celebrating fuel it never
 * added.
 *
 * Every failure is silent. The rocket is a reward for a save that has
 * already happened; a fuel read that fails must never look like the save
 * failed, and must never block the screen that made it. An account on no
 * squad has no rocket and sees no launch.
 */
export function useFuelLaunch(): FuelLauncher {
  const before = useRef<number | null>(null);
  const [launch, setLaunch] = useState<FuelLaunch | null>(null);

  useEffect(() => {
    let active = true;
    fetchMyFuel(todayIso())
      .then((fuel) => {
        // A check that already landed knows better than this first read.
        if (active && before.current === null) before.current = fuel;
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function check(reason: FuelReason) {
    let now: number | null;
    try {
      now = await fetchMyFuel(todayIso());
    } catch {
      return;
    }
    const from = before.current;
    before.current = now;
    // No first reading, or no squad: nothing to measure against.
    if (from === null || now === null) return;
    if (now > from) setLaunch({ reason, from, to: now });
  }

  return { launch, check, dismiss: () => setLaunch(null) };
}

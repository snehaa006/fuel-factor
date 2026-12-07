import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { EventPlan } from '@/components/event-plan';
import { useStrings } from '@/i18n';
import { shiftDate } from '@/lib/clock';
import { stepsOn } from '@/lib/meal-timing';
import { displayTime, nowMinutes } from '@/lib/session';
import { useSchedule } from '@/lib/use-schedule';
import { useTheme } from '@/theme';

/**
 * Today's plan, from the calendar: the sessions and matches on today, and the
 * night before tomorrow's match, with the programme's meal steps at their
 * times. Nothing at all on a day with neither, and nothing if the calendar
 * cannot be read: Today never waits on it.
 *
 * Folded to the next step on the clock, with the whole plan a tap away: the
 * words are the programme's and all of them are still here, but Today only
 * needs the one that comes next.
 *
 * Opening Today is also what keeps the phone's meal reminders current.
 */
export function ScheduleToday({ today, testID = 'schedule-today' }: { today: string; testID?: string }) {
  const router = useRouter();
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const s = t.schedule;
  const schedule = useSchedule(today, { remind: true });
  const [open, setOpen] = useState(false);

  if (schedule.status !== 'ready') return null;
  const steps = stepsOn(today, schedule.events, schedule.templates);
  if (steps.length === 0) return null;

  // The first step whose time has not passed yet. None left, and the folded
  // card is just the day's headline and the way to the rest.
  const now = nowMinutes();
  const next = steps.find((s) => s.from !== null && (s.until ?? s.from) >= now);

  const tomorrow = shiftDate(today, 1);
  const headlines = schedule.events
    .filter((e) => e.date === today || (e.date === tomorrow && e.kind === 'match'))
    .map((e) => ({
      id: e.id,
      text:
        e.date === today
          ? s.todayEvent(s.kinds[e.kind], displayTime(e.startsAt))
          : s.tomorrowMatch(displayTime(e.startsAt)),
      title: e.title,
    }));

  return (
    <View
      testID={testID}
      style={{
        backgroundColor: colors['pisang-tint'],
        borderRadius: radius['radius-lg'],
        padding: spacing['space-4'],
        gap: spacing['space-3'],
      }}
    >
      <Text style={[typography.label, { color: colors['pisang-deep'] }]}>{s.todayHeading}</Text>
      {headlines.map((h) => (
        <View key={h.id} style={{ gap: 2 }}>
          <Text testID={`${testID}-event-${h.id}`} style={[typography['heading-m'], { color: colors.ink }]}>
            {h.text}
          </Text>
          {h.title !== null && (
            <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>{h.title}</Text>
          )}
        </View>
      ))}
      {open ? (
        <EventPlan steps={steps} compact testID={`${testID}-plan`} />
      ) : (
        next !== undefined && <EventPlan steps={[next]} compact testID={`${testID}-next`} />
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing['space-3'] }}>
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          testID={`${testID}-toggle`}
          hitSlop={8}
        >
          <Text style={[typography['body-s'], { color: colors['kecap-deep'] }]}>
            {open ? s.hidePlan : s.showPlan}
          </Text>
        </Pressable>
        <Pressable onPress={() => router.push('/schedule')} accessibilityRole="link" testID={`${testID}-open`} hitSlop={8}>
          <Text style={[typography['body-s'], { color: colors['kecap-deep'] }]}>{s.seeSchedule}</Text>
        </Pressable>
      </View>
    </View>
  );
}

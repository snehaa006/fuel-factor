import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { EventPlan } from '@/components/event-plan';
import { useStrings } from '@/i18n';
import { shiftDate } from '@/lib/clock';
import { stepsOn } from '@/lib/meal-timing';
import { displayTime } from '@/lib/session';
import { useSchedule } from '@/lib/use-schedule';
import { useTheme } from '@/theme';

/**
 * Today's plan, from the calendar: the sessions and matches on today, and the
 * night before tomorrow's match, with the programme's meal steps at their
 * times. Nothing at all on a day with neither, and nothing if the calendar
 * cannot be read: Today never waits on it.
 *
 * Opening Today is also what keeps the phone's meal reminders current.
 */
export function ScheduleToday({ today, testID = 'schedule-today' }: { today: string; testID?: string }) {
  const router = useRouter();
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const s = t.schedule;
  const schedule = useSchedule(today, { remind: true });

  if (schedule.status !== 'ready') return null;
  const steps = stepsOn(today, schedule.events, schedule.templates);
  if (steps.length === 0) return null;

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
      <EventPlan steps={steps} compact testID={`${testID}-plan`} />
      <Pressable onPress={() => router.push('/schedule')} accessibilityRole="link" testID={`${testID}-open`}>
        <Text style={[typography['body-m'], { color: colors['kecap-deep'] }]}>{s.seeSchedule}</Text>
      </Pressable>
    </View>
  );
}

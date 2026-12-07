import { useContext, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { CalendarSheet, shortDate } from '@/components/calendar';
import { setSimulatedDate, shiftDate, useSimulatedDate } from '@/lib/clock';
import { todayIso } from '@/lib/today';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * The time machine's controls, floating over every screen while testing.
 *
 * On the real date it is a small date chip in the bottom corner, out of the
 * way of the buttons underneath it: tap it for a month calendar. Once a date
 * is picked it grows into the full pill -- step back a day, the date, step
 * forward a day -- and turns `cabai`, because forgetting it is on means
 * logging into the wrong day. Stepping is the fast path for logging a month
 * in one sitting: log the day, tap ›, log the next.
 *
 * The month grid is `components/calendar.tsx` now, shared with every field
 * that asks a user for a date. It was this component's own until the coach's
 * start date and the recall's "which day was it" stopped being text boxes.
 *
 * In every build: there is one app.
 */

export function TimeMachine() {
  return <TimeMachinePill />;
}

function TimeMachinePill() {
  const simulated = useSimulatedDate();
  // Read without the throwing hook: this floats over every screen, and a
  // missing provider should cost a few pixels of inset, not the app.
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const [open, setOpen] = useState(false);

  const real = todayIso(new Date());
  const today = simulated ?? real;
  const travelling = simulated !== null && simulated !== real;

  const go = (date: string) => setSimulatedDate(date === real ? null : date);

  const fill = travelling ? colors.cabai : colors['surface-raised'];
  const ink = travelling ? colors['on-bright'] : colors.ink;

  const sheet = open && (
    <CalendarSheet
      value={today}
      openAt={today}
      highlight={real}
      title={t.timeMachine.title}
      hint={t.timeMachine.hint}
      footerLabel={t.timeMachine.backToReal(shortDate(real, t))}
      onFooter={() => {
        go(real);
        setOpen(false);
      }}
      onPick={(date) => {
        go(date);
        setOpen(false);
      }}
      onClose={() => setOpen(false)}
      testPrefix="time-machine"
    />
  );

  // The real date: one small chip in the corner. The arrows only matter once
  // the app is somewhere else in time.
  if (!travelling) {
    return (
      <>
        <View
          pointerEvents="box-none"
          style={[styles.corner, { bottom: bottomInset + spacing['space-3'], right: spacing['space-3'] }]}
        >
          <Pressable
            testID="time-machine"
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t.timeMachine.label(shortDate(today, t))}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: pressed ? colors['surface-sunken'] : fill,
                borderRadius: radius['radius-pill'],
                borderColor: colors.hairline,
              },
            ]}
          >
            <Text testID="time-machine-date" style={[typography['body-s'], { color: colors['ink-muted'] }]}>
              {shortDate(today, t)}
            </Text>
          </Pressable>
        </View>
        {sheet}
      </>
    );
  }

  return (
    <>
      <View
        pointerEvents="box-none"
        style={[styles.dock, { bottom: bottomInset + spacing['space-3'] }]}
      >
        <View
          testID="time-machine"
          style={[
            styles.pill,
            {
              backgroundColor: fill,
              borderRadius: radius['radius-pill'],
              borderColor: colors.hairline,
            },
          ]}
        >
          <Pressable
            onPress={() => go(shiftDate(today, -1))}
            accessibilityRole="button"
            accessibilityLabel={t.timeMachine.previousDay}
            testID="time-machine-back"
            style={styles.step}
          >
            <Text style={[typography['heading-m'], { color: ink }]}>‹</Text>
          </Pressable>
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t.timeMachine.label(shortDate(today, t))}
            testID="time-machine-open"
            style={styles.middle}
          >
            <Text style={[typography.label, { color: ink }]}>{t.timeMachine.title}</Text>
            <Text testID="time-machine-date" style={[typography['body-s'], { color: ink }]}>
              {shortDate(today, t)}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => go(shiftDate(today, 1))}
            accessibilityRole="button"
            accessibilityLabel={t.timeMachine.nextDay}
            testID="time-machine-forward"
            style={styles.step}
          >
            <Text style={[typography['heading-m'], { color: ink }]}>›</Text>
          </Pressable>
        </View>
      </View>

      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  corner: { position: 'absolute' },
  chip: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 32,
    justifyContent: 'center',
    opacity: 0.92,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  step: { paddingHorizontal: 14, paddingVertical: 6, minWidth: 44, alignItems: 'center' },
  middle: { alignItems: 'center', paddingHorizontal: 6, paddingVertical: 6, minWidth: 110 },
});

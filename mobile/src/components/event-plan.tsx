import { StyleSheet, Text, View } from 'react-native';

import { useStrings } from '@/i18n';
import type { PlannedStep } from '@/lib/meal-timing';
import { stepSummary } from '@/lib/meal-timing';
import { useLanguage } from '@/lib/preferences';
import { displayTime } from '@/lib/session';
import { useTheme } from '@/theme';

export type EventPlanProps = {
  steps: PlannedStep[];
  /** The whole step, or one line of it for a card that only has the room. */
  compact?: boolean;
  testID?: string;
};

/** "14:00–15:00", "08:00", or nothing where the template gives no clock. */
export function clockOf(step: PlannedStep, window: (from: string, until: string) => string): string | null {
  if (step.from === null) return null;
  return step.until === null ? displayTime(step.from) : window(displayTime(step.from), displayTime(step.until));
}

/**
 * The programme's meal plan for one session or match, on the clock: each
 * template step in the template's order, with the time it applies to this
 * event where the template's own label gives one. The words are the
 * template's, in the athlete's language (`lib/meal-timing.ts`).
 */
export function EventPlan({ steps, compact = false, testID }: EventPlanProps) {
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  const language = useLanguage();
  const pick = (en: string | null, id: string | null) => (language === 'id' && id ? id : en);

  return (
    <View testID={testID} style={{ gap: spacing['space-3'] }}>
      {steps.map((planned, i) => {
        const { step } = planned;
        const label = pick(step.timeLabel, step.timeLabelId);
        const heading = pick(step.heading, step.headingId);
        const detail = pick(step.detail, step.detailId) ?? step.detail;
        const clock = clockOf(planned, t.schedule.window);
        const last = i === steps.length - 1;
        return (
          <View key={planned.key} style={styles.step} testID={testID ? `${testID}-step-${step.position}` : undefined}>
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: colors.pisang, borderColor: colors['pisang-deep'] }]} />
              {!last && <View style={[styles.line, { backgroundColor: colors.hairline }]} />}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.top}>
                {label !== null && (
                  <Text style={[typography.label, styles.label, { color: colors['pisang-deep'] }]}>{label}</Text>
                )}
                {clock !== null && (
                  <Text
                    testID={testID ? `${testID}-clock-${step.position}` : undefined}
                    style={[typography['heading-m'], styles.clock, { color: colors.ink }]}
                  >
                    {clock}
                  </Text>
                )}
              </View>
              {compact ? (
                <Text style={[typography['body-m'], { color: colors.ink }]}>{stepSummary(heading, detail)}</Text>
              ) : (
                <>
                  {heading !== null && (
                    <Text style={[typography['heading-m'], { color: colors.ink }]}>{heading}</Text>
                  )}
                  <Text style={[typography['body-m'], { color: colors['ink-muted'] }]}>{detail}</Text>
                </>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: 12 },
  rail: { width: 14, alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginTop: 2 },
  line: { width: 2, flex: 1, marginTop: 2 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  label: { flexShrink: 1 },
  // "14:00–15:00" on one line, however long the label beside it.
  clock: { flexShrink: 0 },
});

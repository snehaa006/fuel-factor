import { Text, View } from 'react-native';

import { useStrings } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * "Fuel Factor is a nutrition education tool, not a clinical service."
 *
 * One of the clinical safeguards (4 December 2026): every screen that gives
 * advice carries it. Small and quiet, at the foot of the screen, so it is
 * always there without competing with what the screen is for.
 */
export function EducationNote({ testID = 'education-note' }: { testID?: string }) {
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  return (
    <Text
      testID={testID}
      accessibilityRole="text"
      style={[
        typography['body-s'],
        { color: colors['ink-faint'], textAlign: 'center', marginTop: spacing['space-6'] },
      ]}
    >
      {t.safeguards.education}
    </Text>
  );
}

/**
 * "Speak to a doctor before starting any supplement."
 *
 * The other safeguard that is a line of text: under the place an athlete
 * writes down a supplement, and under any lesson, fact or question that
 * talks about one (`mentionsSupplement`). Set apart with a rule on its left
 * so it reads as a caution attached to what is above it, not as more of it.
 */
export function SupplementNote({ testID = 'supplement-note' }: { testID?: string }) {
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  return (
    <View
      testID={testID}
      style={{
        borderLeftWidth: 3,
        borderLeftColor: colors.pisang,
        paddingLeft: spacing['space-2'],
        paddingVertical: spacing['space-1'],
      }}
    >
      <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>{t.safeguards.supplement}</Text>
    </View>
  );
}

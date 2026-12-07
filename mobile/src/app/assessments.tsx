import { Redirect, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AssessmentPanel } from '@/components/assessment-panel';
import { OPEN_BOTH_FOR_TESTING, phaseAccess, withRecallFill } from '@/lib/assessments';
import { useMyAssessments } from '@/lib/use-assessments';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * The athlete's own ASSESSMENTS: Week 0 at baseline, Week 4 at follow-up, and
 * the before-and-after comparison with Δ worked out.
 */
export default function AssessmentsScreen() {
  const router = useRouter();
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  const state = useMyAssessments();

  if (state.status === 'loading') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.pisang} />
      </SafeAreaView>
    );
  }

  if (state.status === 'needs-onboarding') return <Redirect href="/" />;

  if (state.status === 'error') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <Text
          testID="assessments-error"
          style={[typography['body-m'], { color: colors['cabai-deep'], padding: spacing['space-6'], textAlign: 'center' }]}
        >
          {state.message}
        </Text>
      </SafeAreaView>
    );
  }

  // Saved values, with the recall's averages in the fields nobody has filled.
  const pairs = withRecallFill(state.pairs, state.fill);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[{ paddingHorizontal: spacing['space-4'], paddingTop: spacing['space-4'] }, styles.content]}
      >
        <Pressable onPress={() => router.back()} accessibilityRole="button" testID="assessments-back">
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.common.back}</Text>
        </Pressable>

        <Text style={[typography['display-l'], { color: colors.ink, marginTop: spacing['space-2'] }]}>
          {t.assess.title}
        </Text>
        <Text style={[typography['body-m'], { color: colors['ink-muted'], marginTop: spacing['space-2'] }]}>
          {t.assess.athleteLead}
        </Text>
        {OPEN_BOTH_FOR_TESTING && (
          <Text
            testID="assessments-testing"
            style={[typography['body-s'], { color: colors['pisang-deep'], marginTop: spacing['space-2'] }]}
          >
            {t.assess.testingMode}
          </Text>
        )}

        <View style={{ marginTop: spacing['space-6'] }}>
          <AssessmentPanel
            participantId={state.participantId}
            pairs={pairs}
            fill={state.fill}
            access={{
              pre: phaseAccess('pre', state.programme, undefined, t),
              post: phaseAccess('post', state.programme, undefined, t),
            }}
            onSave={(phase, values) => state.save(state.participantId, phase, values)}
            comparison={[{ participantId: state.participantId, name: state.name, pairs }]}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: 64 },
});

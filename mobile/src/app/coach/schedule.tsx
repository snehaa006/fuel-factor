import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { ScheduleView } from '@/components/schedule-view';
import { useStrings } from '@/i18n';
import { localised } from '@/lib/errors';
import { todayIso } from '@/lib/today';
import { useCoachTeam } from '@/lib/use-coach-team';
import { useTheme } from '@/theme';

/**
 * The squad's calendar, for its coach: training sessions and matches with
 * times, once for the whole team. Every athlete on the team sees them, with
 * the programme's meal plan at those times.
 */
export default function CoachSchedule() {
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  const team = useCoachTeam();

  if (team.status === 'loading') {
    return (
      <View style={[styles.centre, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.pisang} />
      </View>
    );
  }
  if (team.status === 'needs-account') return <Redirect href="/coach/account" />;
  if (team.status === 'no-team') return <Redirect href="/coach/team" />;
  if (team.status === 'error') {
    return (
      <View style={[styles.centre, { backgroundColor: colors.surface, padding: spacing['space-6'] }]}>
        <Text testID="coach-schedule-error" style={[typography['body-m'], { color: colors['cabai-deep'] }]}>
          {localised(team.message, t)}
        </Text>
      </View>
    );
  }

  return <ScheduleView mode="coach" owner={{ teamId: team.team.id }} today={todayIso()} />;
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

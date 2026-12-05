import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ScheduleView } from '@/components/schedule-view';
import { todayIso } from '@/lib/today';
import { useAccount } from '@/lib/use-account';
import { useTheme } from '@/theme';

/**
 * The athlete's schedule: the squad's training and matches, their own extra
 * sessions, the programme's meal plan on each one's clock, and the switch for
 * meal reminders. A coach opening this is sent to the squad's.
 */
export default function Schedule() {
  const { colors } = useTheme();
  const account = useAccount();

  if (account.status === 'loading') {
    return (
      <View style={[styles.centre, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.pisang} />
      </View>
    );
  }
  if (account.status === 'ready' && account.account.role === 'coach') return <Redirect href="/coach/schedule" />;
  if (account.status !== 'ready' || account.account.role !== 'athlete') return <Redirect href="/" />;

  return (
    <ScheduleView
      mode="athlete"
      owner={{ participantId: account.account.participantId }}
      today={todayIso()}
    />
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

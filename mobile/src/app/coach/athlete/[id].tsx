import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { longDate } from '@/components/calendar';

import { GapReport } from '@/components/gap-report';
import { fetchSquadGuardianConsents, type ConsentStatus } from '@/lib/guardian-consent';
import { useAccount } from '@/lib/use-account';
import { GAP_WINDOW_DAYS, useGaps } from '@/lib/use-gaps';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * One athlete's fuel gaps, as their coach sees them.
 *
 * The consent screen tells every athlete that Fuel Factor "shows you and your
 * coach where your fuel gaps are". The athlete half had the charts; the coach
 * half had a one-line count per athlete and no way to see the days behind it.
 * This is that view: the same fortnight, the same bars, the same bands, drawn
 * by the same component as the athlete's own screen so the two can never
 * disagree about a day.
 *
 * It is the coach-side answer to "what does the app do with the data": a
 * squad's eating against the programme's targets, athlete by athlete, without
 * a dietitian reading each log.
 *
 * At the foot, whose parent or guardian consented and how to reach them.
 * The dashboard card only says when nobody has.
 *
 * Who may open it is the same rule as the dashboard: a coach account. An
 * athlete is handed back to `/`, and a coach asking about somebody outside
 * their squad gets no row from the database -- row level security answers
 * that, not this screen -- and is told so.
 */
export default function CoachAthleteGaps() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const account = useAccount();
  const { colors, spacing, typography } = useTheme();

  if (account.status === 'loading') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.pisang} />
      </SafeAreaView>
    );
  }

  if (account.status === 'error') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <Text
          testID="coach-gaps-account-error"
          style={[
            typography['body-m'],
            { color: colors['cabai-deep'], padding: spacing['space-6'], textAlign: 'center' },
          ]}
        >
          {account.message}
        </Text>
      </SafeAreaView>
    );
  }

  if (account.account.role === 'signed-out') return <Redirect href="/coach/account" />;
  // An athlete never renders a coach screen; `/` sends them to their own day.
  if (account.account.role === 'athlete') return <Redirect href="/" />;

  return <AthleteGaps participantId={id} />;
}

/** Split out so its queries only ever run for an account allowed to make them. */
function AthleteGaps({ participantId }: { participantId: string }) {
  const router = useRouter();
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  const state = useGaps(participantId);

  const back = (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/coach'))}
      accessibilityRole="button"
      accessibilityLabel={t.coach.backToSquad}
      testID="coach-gaps-back"
    >
      <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.coach.squadCaps}</Text>
    </Pressable>
  );

  if (state.status === 'loading') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.pisang} />
      </SafeAreaView>
    );
  }

  if (state.status === 'error' || state.status === 'needs-onboarding') {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
        <ScrollView contentContainerStyle={[{ paddingHorizontal: spacing['space-4'], paddingTop: spacing['space-4'] }, styles.content]}>
          {back}
          <Text
            testID="coach-gaps-error"
            style={[typography['body-m'], { color: colors['ink-muted'], marginTop: spacing['space-6'] }]}
          >
            {state.status === 'error'
              ? state.message
              : t.coach.notOnSquad}
          </Text>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const { analysis } = state;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: spacing['space-4'], paddingTop: spacing['space-4'] }, styles.content]}>
        {back}
        <View style={{ marginTop: spacing['space-2'] }}>
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>
            {t.coach.gapsCaps(GAP_WINDOW_DAYS)}
          </Text>
          <Text testID="coach-gaps-name" style={[typography['display-l'], { color: colors.ink }]}>
            {analysis.athleteName ?? t.coach.athlete}
          </Text>
          <Text style={[typography['body-m'], { color: colors['ink-muted'] }]}>
            {t.coach.whatTheyLogged}
          </Text>
        </View>

        <GapReport analysis={analysis} reader="coach" testID="coach-gaps" />
        <GuardianLine participantId={participantId} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** Who signed the athlete's consent, and how to reach them. Nothing until it loads. */
function GuardianLine({ participantId }: { participantId: string }) {
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  const [consent, setConsent] = useState<ConsentStatus | null>(null);

  useEffect(() => {
    let live = true;
    fetchSquadGuardianConsents()
      .then((all) => {
        if (live) setConsent(all[participantId] ?? null);
      })
      // The contact line is a convenience; the charts above stand without it.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [participantId]);

  if (consent?.kind !== 'given') return null;
  const r = consent.record;
  return (
    <Text
      testID="coach-gaps-consent"
      style={[typography['body-s'], { color: colors['ink-muted'], marginTop: spacing['space-8'] }]}
    >
      {t.coach.consentGiven(
        r.guardianName,
        t.guardian.relationships[r.relationship],
        longDate(r.signedAt.slice(0, 10), t),
        r.guardianContact
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: 64 },
});

import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GuardianConsentForm } from '@/components/guardian-consent-form';
import { LanguageSwitch } from '@/components/preference-switches';
import { useStrings } from '@/i18n';
import { signOut } from '@/lib/account';
import { localised, messageOf } from '@/lib/errors';
import { fetchMyGuardianConsent, type ConsentStatus } from '@/lib/guardian-consent';
import { useTheme } from '@/theme';

type State = { status: 'loading' } | { status: 'ready'; consent: ConsentStatus } | { status: 'error'; message: string };

/**
 * The guardian consent screen for an athlete already on a squad.
 *
 * A new athlete meets the same form on `/welcome`, before their team code.
 * This route is for everybody who joined before the form existed, and for an
 * athlete whose parent withdrew: nothing else in the athlete's app opens
 * until a parent or guardian signs here (`GuardianGate`, `GuardianWatch`).
 */
export default function GuardianConsentScreen() {
  const router = useRouter();
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    fetchMyGuardianConsent()
      .then((consent) => active && setState({ status: 'ready', consent }))
      .catch((e: unknown) => active && setState({ status: 'error', message: messageOf(e) }));
    return () => {
      active = false;
    };
  }, []);

  if (state.status === 'loading') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.pisang} />
      </SafeAreaView>
    );
  }

  // Already given: `/` decides what comes next.
  if (state.status === 'ready' && state.consent.kind === 'given' && !done) return <Redirect href="/" />;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: spacing['space-6'], paddingTop: spacing['space-6'] }, styles.content]}>
        <LanguageSwitch compact testID="guardian-language" />

        {state.status === 'error' && (
          <Text testID="guardian-load-error" style={[typography['body-m'], { color: colors['cabai-deep'] }]}>
            {state.message}
          </Text>
        )}

        {done ? (
          <View style={{ gap: spacing['space-4'] }}>
            <Text testID="guardian-done" style={[typography['heading-l'], { color: colors.ink }]}>
              {t.guardian.handBack}
            </Text>
            <Pressable
              onPress={() => router.replace('/')}
              accessibilityRole="button"
              testID="guardian-done-continue"
              style={{ paddingVertical: spacing['space-3'] }}
            >
              <Text style={[typography['body-l'], { color: colors['air-deep'] }]}>{t.common.continue} →</Text>
            </Pressable>
          </View>
        ) : (
          state.status === 'ready' && (
            <GuardianConsentForm
              withdrawnOn={state.consent.kind === 'withdrawn' ? state.consent.record.withdrawnAt : null}
              onDone={() => setDone(true)}
            />
          )
        )}

        <Pressable
          onPress={() => {
            signOut()
              .then(() => router.replace('/sign-in'))
              .catch((e: unknown) => setState({ status: 'error', message: localised(messageOf(e), t) }));
          }}
          accessibilityRole="button"
          testID="guardian-sign-out"
          style={{ paddingVertical: spacing['space-3'] }}
        >
          <Text style={[typography['body-s'], { color: colors['ink-muted'], textAlign: 'center' }]}>
            {t.common.signOut}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: 64, gap: 24 },
});

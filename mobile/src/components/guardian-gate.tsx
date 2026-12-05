import { Redirect, usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { messageOf } from '@/lib/errors';
import { fetchMyGuardianConsent, needsGuardianConsent } from '@/lib/guardian-consent';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';

type GateState = { status: 'loading' } | { status: 'given' } | { status: 'needed' } | { status: 'error'; message: string };

/**
 * Nothing behind this renders until a parent or guardian has consented.
 *
 * Wrapped around the athlete's way in at `/`, outside the programme gate:
 * before day one or after it, an athlete with no live consent sees the
 * consent screen and nothing else.
 *
 * **It fails closed.** If the consent cannot be read the athlete is told
 * why and goes no further, because the alternative is collecting a child's
 * health data on the strength of a network error.
 */
export function GuardianGate({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const [state, setState] = useState<GateState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    fetchMyGuardianConsent()
      .then((status) => {
        if (active) setState({ status: status.kind === 'given' ? 'given' : 'needed' });
      })
      .catch((e: unknown) => {
        if (active) setState({ status: 'error', message: messageOf(e) });
      });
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

  if (state.status === 'error') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <View style={styles.pad}>
          <Text testID="guardian-gate-error" style={{ color: colors['cabai-deep'], textAlign: 'center' }}>
            {state.message}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (state.status === 'needed') return <Redirect href="/guardian-consent" />;

  return <>{children}</>;
}

/** Routes that never need the athlete's consent to be shown. */
export function isConsentExempt(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/sign-in' ||
    pathname === '/welcome' ||
    pathname === '/guardian-consent' ||
    // Where a parent sees the consent and withdraws it.
    pathname === '/profile' ||
    pathname.startsWith('/coach') ||
    pathname.startsWith('/join')
  );
}

/**
 * The same rule for every other route, from the root layout.
 *
 * `/` is the way into the app on a phone, but not the only one: a web reload
 * restores the last route, a link can open a screen directly, and the time
 * machine remounts wherever it is. Each navigation asks (one read per
 * account, remembered) and sends an athlete with no live consent to the
 * consent screen. Renders nothing.
 */
export function GuardianWatch() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (isConsentExempt(pathname)) return;
    let active = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        const userId = data.session?.user.id;
        if (!userId) return;
        if ((await needsGuardianConsent(userId)) && active) router.replace('/guardian-consent');
      })
      .catch(() => {
        // The screen itself reads through row level security and reports its
        // own failure; `/` and the gate fail closed on the way in.
      });
    return () => {
      active = false;
    };
  }, [pathname, router]);

  return null;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  pad: { padding: 24 },
});

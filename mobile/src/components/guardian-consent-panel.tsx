import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { longDate } from '@/components/calendar';
import { PushButton } from '@/components/push-button';
import { useStrings } from '@/i18n';
import { localised, messageOf } from '@/lib/errors';
import {
  fetchMyGuardianConsent,
  withdrawGuardianConsent,
  type ConsentStatus,
} from '@/lib/guardian-consent';
import { useTheme } from '@/theme';

/**
 * The parent or guardian's consent on the athlete's Profile, and the way to
 * withdraw it.
 *
 * Withdrawing has to be as easy as giving, so it is here, two taps, with no
 * reason asked. Once withdrawn the app goes back to the consent screen and
 * collects nothing more; the row is kept with the time it was withdrawn, and
 * the coach sees that rather than the athlete's data. Deleting what is
 * already held is a request to the programme team, and the warning says so.
 */
export function GuardianConsentPanel({ testID = 'profile-guardian' }: { testID?: string }) {
  const router = useRouter();
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const p = t.profile;

  const [status, setStatus] = useState<ConsentStatus | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchMyGuardianConsent()
      .then((s) => active && setStatus(s))
      .catch((e: unknown) => active && setError(localised(messageOf(e), t)));
    return () => {
      active = false;
    };
  }, [t]);

  async function withdraw() {
    setBusy(true);
    setError(null);
    try {
      await withdrawGuardianConsent();
      router.replace('/guardian-consent');
    } catch (e) {
      setError(localised(messageOf(e), t));
    } finally {
      setBusy(false);
    }
  }

  const line =
    status === null
      ? null
      : status.kind === 'given'
        ? p.guardianGiven(
            status.record.guardianName,
            t.guardian.relationships[status.record.relationship],
            longDate(status.record.signedAt.slice(0, 10), t)
          )
        : status.kind === 'withdrawn'
          ? p.guardianWithdrawn(longDate((status.record.withdrawnAt ?? '').slice(0, 10), t))
          : p.guardianMissing;

  return (
    <View
      testID={testID}
      style={{
        marginTop: spacing['space-4'],
        backgroundColor: colors['surface-raised'],
        borderRadius: radius['radius-lg'],
        padding: spacing['space-4'],
        gap: spacing['space-3'],
      }}
    >
      <Text style={[typography.label, { color: colors['ink-muted'] }]}>{p.guardianCaps}</Text>
      {line !== null && (
        <Text testID={`${testID}-status`} style={[typography['body-m'], { color: colors.ink }]}>
          {line}
        </Text>
      )}

      {status?.kind === 'given' &&
        (confirm ? (
          <>
            <Text testID={`${testID}-warning`} style={[typography['body-m'], { color: colors.ink }]}>
              {p.withdrawWarning}
            </Text>
            <PushButton
              label={busy ? p.withdrawing : p.yesWithdraw}
              variant="alert"
              fullWidth
              disabled={busy}
              testID={`${testID}-withdraw-confirm`}
              onPress={() => {
                withdraw().catch((e: unknown) => setError(localised(messageOf(e), t)));
              }}
            />
            <PushButton
              label={p.keepConsent}
              variant="ghost"
              fullWidth
              testID={`${testID}-withdraw-cancel`}
              onPress={() => setConfirm(false)}
            />
          </>
        ) : (
          <PushButton
            label={p.withdraw}
            variant="ghost"
            fullWidth
            testID={`${testID}-withdraw`}
            onPress={() => setConfirm(true)}
          />
        ))}

      {error !== null && (
        <Text testID={`${testID}-error`} style={[typography['body-s'], { color: colors['cabai-deep'] }]}>
          {error}
        </Text>
      )}
    </View>
  );
}

import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GuardianConsentForm } from '@/components/guardian-consent-form';
import { LanguageSwitch } from '@/components/preference-switches';
import { PushButton } from '@/components/push-button';
import { useStrings } from '@/i18n';
import { signOut } from '@/lib/account';
import { claimParticipant, teamRoster, type RosterEntry } from '@/lib/auth';
import { teamByCode } from '@/lib/join';
import { localised, messageOf } from '@/lib/errors';
import { fetchMyGuardianConsent } from '@/lib/guardian-consent';
import { normaliseCode } from '@/lib/invite';
import { useAccount } from '@/lib/use-account';
import { useTheme } from '@/theme';

type Step = 'checking' | 'consent' | 'team' | 'athlete';

/**
 * The onboarding gate: an account meets its squad.
 *
 * Consent first and always: decision 8 of the brief makes it blocking. Since 4
 * December 2026 it is a parent or guardian's consent, signed by them on this
 * phone (`GuardianConsentForm`), not a box the athlete ticks on their behalf:
 * Indonesia's UU PDP 2022 asks for a parent or guardian's consent to process
 * a child's data, and health data most of all. The database refuses to link
 * an account to an athlete without it, so there is no path into the app that
 * skips this screen. An account whose parent has already signed (an athlete
 * who came back to find their team again) goes straight to the team code.
 *
 * Then a team code -- still, and for the original reason. The athletes are 14
 * to 16 and the squad is handed one code, not a credential each. What changed
 * underneath is only what the code is attached to: it used to *be* the
 * identity, on top of an anonymous session that lived in one app install and
 * died with it. Now the account is the identity and the code is what links it
 * to a squad and a name on the roster, so a new phone signs in and is already
 * that athlete.
 *
 * This screen no longer signs anybody in. Reaching it means there is already
 * an account; `/` is what decides that and sends them here.
 */
export default function Welcome() {
  const router = useRouter();
  const account = useAccount();
  // An invite link that landed on the questionnaire and was sent here instead
  // arrives with its code, so nobody types six characters they already have.
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();

  const [step, setStep] = useState<Step>('checking');
  const [withdrawnOn, setWithdrawnOn] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState(() => normaliseCode(code ?? ''));
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function findTeam() {
    setBusy(true);
    setError(null);
    try {
      const entries = await teamRoster(joinCode);
      if (entries.length === 0) {
        // A team a coach has only just created has nobody on it yet, which
        // reads identically to a wrong code through `team_roster` alone. Ask
        // whether the team exists before telling somebody their code is bad.
        const team = await teamByCode(joinCode);
        if (team === null) {
          setError(t.welcome.noTeam);
          return;
        }
        // Consent was taken two steps ago and travels with them, so the
        // questionnaire does not ask the same question a second time.
        router.push({
          pathname: '/join/[code]',
          params: { code: normaliseCode(joinCode), consented: '1' },
        });
        return;
      }
      setRoster(entries);
      setStep('athlete');
    } catch (e) {
      setError(localised(messageOf(e), t));
    } finally {
      setBusy(false);
    }
  }

  /** Past the consent, onto the team code -- and straight on to the lookup when a link brought one. */
  function toTeam() {
    setStep('team');
    if (normaliseCode(code ?? '') !== '') {
      findTeam().catch((e: unknown) => setError(localised(messageOf(e), t)));
    }
  }

  useEffect(() => {
    let active = true;
    fetchMyGuardianConsent()
      .then((consent) => {
        if (!active) return;
        if (consent.kind === 'given') {
          toTeam();
          return;
        }
        setWithdrawnOn(consent.kind === 'withdrawn' ? consent.record.withdrawnAt : null);
        setStep('consent');
      })
      .catch(() => {
        // Ask for it: the database refuses a claim without it either way.
        if (active) setStep('consent');
      });
    return () => {
      active = false;
    };
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function claim(entry: RosterEntry) {
    setBusy(true);
    setError(null);
    try {
      // Reaching this step means a parent or guardian has signed, and the
      // database checks that again before it links the account.
      await claimParticipant(joinCode, entry.participant_code, true);
      router.replace('/today');
    } catch (e) {
      setError(localised(messageOf(e), t));
    } finally {
      setBusy(false);
    }
  }

  const heading = (text: string) => (
    <Text style={[typography['display-l'], { color: colors.ink }]}>{text}</Text>
  );

  // A gate reached without an account, or by somebody who is past it already.
  // `/` owns that decision, so it is handed straight back rather than being
  // answered a second way here.
  if (account.status === 'ready' && account.account.role !== 'unlinked') {
    return <Redirect href="/" />;
  }

  const signedInAs =
    account.status === 'ready' && account.account.role === 'unlinked'
      ? account.account.email
      : null;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={[styles.content, { padding: spacing['space-6'] }]}>
        {/* Carried over from the sign-in, and still here because this is the
            screen that asks for consent: the words agreed to should be in the
            language the athlete reads best. */}
        <LanguageSwitch compact testID="welcome-language" />

        {/* Which account is about to be tied to an athlete. It is the one
            thing on this screen that is irreversible from the phone, so the
            email is shown rather than assumed, with the way out beside it. */}
        {signedInAs !== null && (
          <View
            testID="signed-in-as"
            style={[
              styles.notice,
              {
                backgroundColor: colors['surface-raised'],
                borderRadius: radius['radius-lg'],
                padding: spacing['space-4'],
              },
            ]}
          >
            <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.welcome.signedInAs}</Text>
            <Text style={[typography['body-m'], { color: colors.ink, marginTop: 4 }]}>
              {signedInAs}
            </Text>
            <Pressable
              onPress={() => {
                signOut()
                  .then(() => router.replace('/sign-in'))
                  .catch((e: unknown) => setError(localised(messageOf(e), t)));
              }}
              accessibilityRole="button"
              testID="welcome-sign-out"
              style={{ paddingTop: spacing['space-2'] }}
            >
              <Text style={[typography['body-s'], { color: colors['air-deep'] }]}>
                {t.welcome.notYou}
              </Text>
            </Pressable>
          </View>
        )}

        {step === 'checking' && <ActivityIndicator color={colors.pisang} />}

        {step === 'consent' && (
          <GuardianConsentForm withdrawnOn={withdrawnOn} onDone={toTeam} testID="guardian" />
        )}

        {step === 'team' && (
          <View style={{ gap: spacing['space-4'] }}>
            {heading(t.welcome.teamCodeHeading)}
            <Text style={[typography['body-m'], { color: colors['ink-muted'] }]}>
              {t.welcome.teamCodeHint}
            </Text>
            <TextInput
              value={joinCode}
              // Normalised here, not just asked of the keyboard: see
              // `normaliseCodeText`. A pasted invite link lands as its code.
              onChangeText={(text) => setJoinCode(normaliseCode(text))}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="K7XRMP"
              placeholderTextColor={colors['ink-faint']}
              accessibilityLabel={t.welcome.teamCodeLabel}
              testID="team-code"
              style={[
                typography['heading-m'],
                {
                  backgroundColor: colors['surface-sunken'],
                  borderRadius: radius['radius-lg'],
                  color: colors.ink,
                  padding: spacing['space-4'],
                },
              ]}
            />
            <PushButton
              label={busy ? t.welcome.looking : t.welcome.findTeam}
              fullWidth
              disabled={busy || joinCode.trim().length === 0}
              testID="find-team"
              onPress={findTeam}
            />

            {/* A coach is not an athlete and needs an account, not a team
                code. Said here so a coach handed the squad's link does not
                type their way into claiming a child's row. */}
            <Pressable
              onPress={() => router.push('/coach/account')}
              accessibilityRole="button"
              testID="i-am-a-coach"
              style={{ paddingVertical: spacing['space-3'] }}
            >
              <Text style={[typography['body-m'], { color: colors['air-deep'], textAlign: 'center' }]}>
                {t.common.iAmACoach}
              </Text>
            </Pressable>
          </View>
        )}

        {step === 'athlete' && (
          <View style={{ gap: spacing['space-4'] }}>
            {heading(t.welcome.whichOne)}
            {busy && <ActivityIndicator color={colors.pisang} />}
            {roster.map((entry) => (
              <Pressable
                key={entry.participant_code}
                onPress={entry.claimed || busy ? undefined : () => claim(entry)}
                disabled={entry.claimed || busy}
                accessibilityRole="button"
                accessibilityState={{ disabled: entry.claimed }}
                accessibilityLabel={
                  entry.claimed ? t.welcome.alreadyTaken(entry.name) : t.welcome.iAm(entry.name)
                }
                testID={`athlete-${entry.participant_code}`}
                style={[
                  styles.row,
                  {
                    backgroundColor: entry.claimed ? colors.locked : colors['surface-raised'],
                    borderRadius: radius['radius-lg'],
                    padding: spacing['space-4'],
                  },
                ]}
              >
                <Text
                  style={[
                    typography['heading-m'],
                    { color: entry.claimed ? colors['ink-faint'] : colors.ink },
                  ]}
                >
                  {entry.name}
                </Text>
                <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>
                  {entry.claimed ? t.welcome.onAnotherDevice : entry.participant_code}
                </Text>
              </Pressable>
            ))}

            {/* Somebody the research team has not typed into the tracker yet.
                They fill the programme's questionnaire instead of claiming a
                row, which is the only way a participant row is created from a
                phone. */}
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/join/[code]',
                  params: { code: normaliseCode(joinCode), consented: '1' },
                })
              }
              accessibilityRole="button"
              testID="not-listed"
              style={{ paddingVertical: spacing['space-3'] }}
            >
              <Text style={[typography['body-m'], { color: colors['air-deep'], textAlign: 'center' }]}>
                {t.welcome.notListed}
              </Text>
            </Pressable>
          </View>
        )}

        {error && (
          <Text testID="gate-error" style={[typography['body-m'], { color: colors['cabai-deep'], marginTop: spacing['space-4'] }]}>
            {error}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingBottom: 48, gap: 24 },
  notice: { gap: 2 },
  row: { gap: 2 },
});

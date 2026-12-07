import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { longDate } from '@/components/calendar';
import { CheckBox } from '@/components/check-box';
import { Mascot } from '@/components/mascot';
import { PushButton } from '@/components/push-button';
import { useStrings } from '@/i18n';
import { localised, messageOf } from '@/lib/errors';
import {
  EMPTY_DRAFT,
  RELATIONSHIPS,
  STATEMENTS,
  draftProblems,
  recordGuardianConsent,
  sameName,
  type ConsentDraft,
  type Statement,
} from '@/lib/guardian-consent';
import { welcomeCue } from '@/lib/mascot-copy';
import { useLanguage } from '@/lib/preferences';
import { todayIso } from '@/lib/today';
import { useTheme } from '@/theme';

type Step = 'handoff' | 'notice' | 'sign';

export type GuardianConsentFormProps = {
  /** Called once the consent is recorded. */
  onDone: () => void;
  /** When the last consent on this account was withdrawn, so the screen can say so. */
  withdrawnOn?: string | null;
  testID?: string;
};

/**
 * The parent or guardian's consent, in three steps.
 *
 * 1. **Hand-off.** Addressed to the athlete: the phone goes to a parent or
 *    guardian, and it has to be them. This is the step that turns the old
 *    "my parent has agreed" tick -- a child reporting on an adult -- into the
 *    adult doing it.
 * 2. **The notice.** What is collected, why, who sees it, where it is stored
 *    (Singapore, outside Indonesia), how long it is kept and how to withdraw.
 *    Addressed to the parent.
 * 3. **Signing.** The athlete's name, the parent's name, relationship and a
 *    phone number or email, the four statements ticked one by one, and the
 *    parent's full name typed again as the signature, dated today.
 *
 * The language switch is on the screen around this, so a parent can read it
 * in Bahasa or English; the stored record keeps which one, and its words.
 */
export function GuardianConsentForm({ onDone, withdrawnOn = null, testID = 'guardian' }: GuardianConsentFormProps) {
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const language = useLanguage();
  const g = t.guardian;
  const cue = welcomeCue(t);

  const [step, setStep] = useState<Step>('handoff');
  const [draft, setDraft] = useState<ConsentDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problems = draftProblems(draft);
  const signatureTyped = draft.signature.trim() !== '';
  const signatureWrong = signatureTyped && !sameName(draft.signature, draft.guardianName);
  const athlete = draft.athleteName.trim() === '' ? g.yourChild : draft.athleteName.trim();

  const set = <K extends keyof ConsentDraft>(key: K, value: ConsentDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const toggle = (statement: Statement, on: boolean) =>
    setDraft((d) => ({
      ...d,
      agreed: on ? [...d.agreed.filter((s) => s !== statement), statement] : d.agreed.filter((s) => s !== statement),
    }));

  async function sign() {
    setBusy(true);
    setError(null);
    try {
      await recordGuardianConsent(draft, t, language);
      onDone();
    } catch (e) {
      setError(localised(messageOf(e), t));
    } finally {
      setBusy(false);
    }
  }

  const label = (text: string) => (
    <Text style={[typography.label, { color: colors['ink-muted'] }]}>{text.toUpperCase()}</Text>
  );

  const inputStyle = [
    typography['body-l'],
    {
      backgroundColor: colors['surface-sunken'],
      borderRadius: radius['radius-lg'],
      color: colors.ink,
      padding: spacing['space-4'],
    },
  ];

  if (step === 'handoff') {
    return (
      <View testID={`${testID}-handoff`} style={{ gap: spacing['space-4'] }}>
        <View style={{ alignItems: 'center' }}>
          <Mascot pose={cue.pose} size={120} motion={cue.motion} testID={`${testID}-mascot`} />
        </View>
        <Text style={[typography['display-l'], { color: colors.ink }]}>{g.handoffTitle}</Text>
        {withdrawnOn !== null && (
          <Text
            testID={`${testID}-withdrawn`}
            style={[typography['body-m'], { color: colors['cabai-deep'] }]}
          >
            {g.withdrawnBefore(longDate(withdrawnOn.slice(0, 10), t))}
          </Text>
        )}
        {/* What the app is, in the athlete's own words, before the phone
            changes hands: the same two sentences the old gate showed. */}
        <Text style={[typography['body-l'], { color: colors.ink }]}>{t.consent.whatItIs}</Text>
        <Text style={[typography['body-m'], { color: colors['ink-muted'] }]}>{t.consent.whatItIsNot}</Text>
        <Text style={[typography['body-m'], { color: colors.ink }]}>{g.handoffBody}</Text>
        <PushButton
          label={g.iAmTheGuardian}
          fullWidth
          testID={`${testID}-i-am-guardian`}
          onPress={() => setStep('notice')}
        />
      </View>
    );
  }

  if (step === 'notice') {
    return (
      <View testID={`${testID}-notice`} style={{ gap: spacing['space-4'] }}>
        <Text style={[typography['heading-l'], { color: colors.ink }]}>{g.noticeTitle}</Text>
        <Text style={[typography['body-m'], { color: colors['ink-muted'] }]}>{g.noticeLead}</Text>
        {g.sections.map((section, i) => (
          <View
            key={section.heading}
            testID={`${testID}-section-${i}`}
            style={{
              backgroundColor: colors['surface-raised'],
              borderRadius: radius['radius-lg'],
              padding: spacing['space-4'],
              gap: spacing['space-2'],
            }}
          >
            <Text style={[typography['heading-m'], { color: colors.ink }]}>{section.heading}</Text>
            {section.body.map((para) => (
              <Text key={para} style={[typography['body-m'], { color: colors.ink }]}>
                {para}
              </Text>
            ))}
            {(section.bullets ?? []).map((bullet) => (
              <View key={bullet} style={styles.bullet}>
                <Text style={[typography['body-m'], { color: colors['ink-muted'] }]}>•</Text>
                <Text style={[typography['body-m'], styles.bulletText, { color: colors.ink }]}>{bullet}</Text>
              </View>
            ))}
            {section.note !== undefined && (
              <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>{section.note}</Text>
            )}
          </View>
        ))}
        <PushButton
          label={g.continueToSign}
          fullWidth
          testID={`${testID}-continue`}
          onPress={() => setStep('sign')}
        />
        <PushButton label={t.common.back} variant="ghost" fullWidth onPress={() => setStep('handoff')} />
      </View>
    );
  }

  return (
    <View testID={`${testID}-sign`} style={{ gap: spacing['space-4'] }}>
      <Text style={[typography['display-l'], { color: colors.ink }]}>{g.signTitle}</Text>

      <View style={{ gap: spacing['space-2'] }}>
        {label(g.athleteName)}
        <TextInput
          value={draft.athleteName}
          onChangeText={(text) => set('athleteName', text)}
          accessibilityLabel={g.athleteName}
          autoCapitalize="words"
          testID={`${testID}-athlete-name`}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: spacing['space-2'] }}>
        {label(g.guardianName)}
        <TextInput
          value={draft.guardianName}
          onChangeText={(text) => set('guardianName', text)}
          accessibilityLabel={g.guardianName}
          autoCapitalize="words"
          autoComplete="name"
          testID={`${testID}-guardian-name`}
          style={inputStyle}
        />
      </View>

      <View style={{ gap: spacing['space-2'] }}>
        {label(g.relationship)}
        <View style={styles.pills}>
          {RELATIONSHIPS.map((rel) => {
            const selected = draft.relationship === rel;
            return (
              <Pressable
                key={rel}
                onPress={() => set('relationship', rel)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={g.relationships[rel]}
                testID={`${testID}-relationship-${rel}`}
                style={{
                  backgroundColor: selected ? colors.pisang : colors['surface-sunken'],
                  borderRadius: radius['radius-pill'],
                  paddingVertical: spacing['space-2'],
                  paddingHorizontal: spacing['space-4'],
                }}
              >
                <Text
                  style={[typography['body-s'], { color: selected ? colors['on-bright'] : colors['ink-muted'] }]}
                >
                  {g.relationships[rel]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: spacing['space-2'] }}>
        {label(g.contact)}
        <TextInput
          value={draft.guardianContact}
          onChangeText={(text) => set('guardianContact', text)}
          accessibilityLabel={g.contact}
          autoCapitalize="none"
          autoCorrect={false}
          testID={`${testID}-contact`}
          style={inputStyle}
        />
        <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>{g.contactHint}</Text>
      </View>

      <View style={{ gap: spacing['space-3'] }}>
        {label(g.confirmCaps)}
        {STATEMENTS.map((statement) => (
          <CheckBox
            key={statement}
            label={g.statements[statement](athlete)}
            checked={draft.agreed.includes(statement)}
            onChange={(on) => toggle(statement, on)}
            testID={`${testID}-statement-${statement}`}
          />
        ))}
      </View>

      <View style={{ gap: spacing['space-2'] }}>
        {label(g.signatureCaps)}
        <TextInput
          value={draft.signature}
          onChangeText={(text) => set('signature', text)}
          accessibilityLabel={g.signature}
          placeholder={g.signature}
          placeholderTextColor={colors['ink-faint']}
          autoCapitalize="words"
          autoCorrect={false}
          testID={`${testID}-signature`}
          style={[inputStyle, { fontStyle: 'italic' }]}
        />
        <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>
          {g.signedOn(longDate(todayIso(), t))}
        </Text>
        {signatureWrong && (
          <Text testID={`${testID}-signature-mismatch`} style={[typography['body-s'], { color: colors['cabai-deep'] }]}>
            {g.signatureMismatch}
          </Text>
        )}
      </View>

      <PushButton
        label={busy ? g.signing : g.sign}
        fullWidth
        variant="success"
        disabled={busy || problems.length > 0}
        testID={`${testID}-sign-button`}
        onPress={() => {
          sign().catch((e: unknown) => setError(localised(messageOf(e), t)));
        }}
      />
      {problems.length > 0 && !signatureWrong && (
        <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>{g.incomplete}</Text>
      )}
      <PushButton label={t.common.back} variant="ghost" fullWidth onPress={() => setStep('notice')} />

      {error !== null && (
        <Text testID={`${testID}-error`} style={[typography['body-m'], { color: colors['cabai-deep'] }]}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bullet: { flexDirection: 'row', gap: 8 },
  bulletText: { flex: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

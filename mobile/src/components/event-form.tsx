import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DateField } from '@/components/calendar';
import { PushButton } from '@/components/push-button';
import { useStrings } from '@/i18n';
import {
  draftProblem,
  EVENT_KINDS,
  MAX_WEEKS,
  TITLE_MAX,
  type EventDraft,
  type EventKind,
} from '@/lib/calendar-events';
import { localised, messageOf } from '@/lib/errors';
import { displayTime, type Minutes } from '@/lib/session';
import { useTheme } from '@/theme';

/** Sessions are on the quarter hour, as on Today's session card. */
const STEP = 15;
const LAST = 24 * 60 - STEP;

export type EventFormProps = {
  /** The first day that can be chosen, and the one the form opens on. */
  today: string;
  /** 'Add a session or match' for the coach; the athlete's own otherwise. */
  title: string;
  onSave: (draft: EventDraft) => Promise<void>;
  onCancel: () => void;
  testID?: string;
};

/**
 * One training session or match, and how many weeks it repeats.
 *
 * A time is stepped on the quarter hour rather than typed, so there is no
 * format to get wrong; the end is optional because a match's final whistle
 * is not always known in advance, and an unset end is shown as unset.
 */
export function EventForm({ today, title, onSave, onCancel, testID = 'event-form' }: EventFormProps) {
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const s = t.schedule;

  const [draft, setDraft] = useState<EventDraft>({
    kind: 'training',
    date: today,
    startsAt: 16 * 60,
    endsAt: 17 * 60 + 30,
    title: '',
    weeks: 1,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = draftProblem(draft);

  const set = (patch: Partial<EventDraft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  async function save() {
    if (problem !== null || saving) return;
    setSaving(true);
    try {
      await onSave(draft);
    } catch (e) {
      setError(messageOf(e));
      setSaving(false);
    }
  }

  const stepButton = (label: string, symbol: string, onPress: () => void, id: string, disabled = false) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={`${testID}-${id}`}
      style={[
        styles.button,
        {
          backgroundColor: disabled ? colors.locked : colors['surface-sunken'],
          borderRadius: radius['radius-pill'],
        },
      ]}
    >
      <Text style={[typography['heading-m'], { color: colors.ink }]}>{symbol}</Text>
    </Pressable>
  );

  const timeRow = (label: string, value: Minutes, apply: (next: Minutes) => void, id: string) => (
    <View style={[styles.row, { gap: spacing['space-3'] }]}>
      <Text style={[typography['body-m'], { color: colors.ink, flex: 1 }]}>{label}</Text>
      {stepButton(t.session.step(label, false), '−', () => apply(Math.max(value - STEP, 0)), `${id}-earlier`)}
      <Text testID={`${testID}-${id}`} style={[typography['heading-m'], styles.value, { color: colors.ink }]}>
        {displayTime(value)}
      </Text>
      {stepButton(t.session.step(label, true), '+', () => apply(Math.min(value + STEP, LAST)), `${id}-later`)}
    </View>
  );

  return (
    <View
      testID={testID}
      style={{
        backgroundColor: colors['surface-raised'],
        borderRadius: radius['radius-lg'],
        padding: spacing['space-4'],
        gap: spacing['space-4'],
      }}
    >
      <Text style={[typography.label, { color: colors['ink-muted'] }]}>{title}</Text>

      <View
        accessibilityRole="radiogroup"
        style={[styles.track, { backgroundColor: colors['surface-sunken'], borderRadius: radius['radius-pill'] }]}
      >
        {EVENT_KINDS.map((kind: EventKind) => {
          const selected = draft.kind === kind;
          return (
            <Pressable
              key={kind}
              onPress={() => set({ kind })}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              testID={`${testID}-kind-${kind}`}
              style={[
                styles.option,
                {
                  backgroundColor: selected ? colors.pisang : 'transparent',
                  borderRadius: radius['radius-pill'],
                  paddingVertical: spacing['space-2'],
                },
              ]}
            >
              <Text style={[typography.label, { color: selected ? colors['on-bright'] : colors['ink-muted'] }]}>
                {s.kinds[kind].toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <DateField
        value={draft.date}
        onChange={(date) => date !== null && set({ date })}
        openAt={draft.date}
        today={today}
        min={today}
        title={s.day}
        accessibilityLabel={s.dayLabel}
        testID={`${testID}-date`}
      />

      <View style={{ gap: spacing['space-3'] }}>
        {timeRow(s.starts, draft.startsAt, (startsAt) => set({ startsAt }), 'starts')}
        {draft.endsAt !== null ? (
          timeRow(s.ends, draft.endsAt, (endsAt) => set({ endsAt }), 'ends')
        ) : null}
        <Pressable
          onPress={() =>
            set({ endsAt: draft.endsAt === null ? Math.min(draft.startsAt + 90, LAST) : null })
          }
          accessibilityRole="button"
          testID={`${testID}-toggle-end`}
        >
          <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>
            {draft.endsAt === null ? s.setEnd : s.noEnd}
          </Text>
        </Pressable>
      </View>

      <View style={{ gap: spacing['space-2'] }}>
        <Text style={[typography.label, { color: colors['ink-muted'] }]}>{s.name.toUpperCase()}</Text>
        <TextInput
          value={draft.title}
          onChangeText={(text) => set({ title: text })}
          placeholder={s.namePlaceholder}
          placeholderTextColor={colors['ink-faint']}
          accessibilityLabel={s.name}
          maxLength={TITLE_MAX + 20}
          testID={`${testID}-name`}
          style={[
            typography['body-m'],
            {
              backgroundColor: colors['surface-sunken'],
              borderRadius: radius['radius-lg'],
              color: colors.ink,
              padding: spacing['space-3'],
            },
          ]}
        />
      </View>

      <View style={[styles.row, { gap: spacing['space-3'] }]}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>{s.weeksLabel.toUpperCase()}</Text>
          <Text testID={`${testID}-weeks`} style={[typography['body-m'], { color: colors.ink }]}>
            {s.weeks(draft.weeks)}
          </Text>
        </View>
        {stepButton(s.fewerWeeks, '−', () => set({ weeks: draft.weeks - 1 }), 'weeks-fewer', draft.weeks <= 1)}
        {stepButton(s.moreWeeks, '+', () => set({ weeks: draft.weeks + 1 }), 'weeks-more', draft.weeks >= MAX_WEEKS)}
      </View>

      {(problem !== null || error !== null) && (
        <Text testID={`${testID}-problem`} style={[typography['body-s'], { color: colors['cabai-deep'] }]}>
          {problem !== null ? (s.problems[problem] ?? problem) : localised(error ?? '', t)}
        </Text>
      )}

      <View style={{ gap: spacing['space-2'] }}>
        <PushButton
          label={saving ? s.saving : s.save}
          onPress={save}
          disabled={problem !== null || saving}
          fullWidth
          testID={`${testID}-save`}
        />
        <PushButton label={s.cancel} onPress={onCancel} variant="ghost" fullWidth testID={`${testID}-cancel`} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  button: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 64, textAlign: 'center' },
  track: { flexDirection: 'row', alignSelf: 'flex-start', gap: 4, padding: 4 },
  option: { minWidth: 96, alignItems: 'center', justifyContent: 'center' },
});

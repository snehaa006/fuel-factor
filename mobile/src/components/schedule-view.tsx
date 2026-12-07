import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { longDate } from '@/components/calendar';
import { EventForm } from '@/components/event-form';
import { EventPlan } from '@/components/event-plan';
import { PushButton } from '@/components/push-button';
import { ReminderSwitch } from '@/components/reminder-switch';
import { EducationNote } from '@/components/safeguard-notes';
import { useStrings } from '@/i18n';
import {
  addEvents,
  deleteEvent,
  deleteSeriesFrom,
  type CalendarEvent,
  type EventDraft,
  type EventOwner,
} from '@/lib/calendar-events';
import { localised, messageOf } from '@/lib/errors';
import { planFor } from '@/lib/meal-timing';
import { displayTime } from '@/lib/session';
import { useSchedule } from '@/lib/use-schedule';
import { useTheme } from '@/theme';

export type ScheduleViewProps = {
  mode: 'athlete' | 'coach';
  /** Where a new event goes: the coach's team, or the athlete's own diary. */
  owner: EventOwner;
  today: string;
};

/**
 * The calendar for the next four weeks, and what to eat around each event.
 *
 * The coach adds and removes the squad's events. An athlete sees the squad's,
 * adds and removes their own, and can turn on meal reminders; they cannot
 * change the squad's. Under every event, the programme's plan on its clock.
 */
export function ScheduleView({ mode, owner, today }: ScheduleViewProps) {
  const router = useRouter();
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const s = t.schedule;
  const schedule = useSchedule(today, { remind: mode === 'athlete' });
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const editable = (e: CalendarEvent) => (mode === 'coach' ? e.owner === 'squad' : e.owner === 'mine');

  async function save(draft: EventDraft) {
    await addEvents(draft, owner);
    setAdding(false);
    schedule.reload();
  }

  async function remove(e: CalendarEvent, series: boolean) {
    setActionError(null);
    try {
      if (series && e.seriesId !== null) await deleteSeriesFrom(e.seriesId, e.date);
      else await deleteEvent(e.id);
      schedule.reload();
    } catch (error) {
      setActionError(messageOf(error));
    }
  }

  const events = schedule.status === 'ready' ? schedule.events : [];
  const days = [...new Set(events.map((e) => e.date))];

  const row = (e: CalendarEvent) => {
    const kind = s.kinds[e.kind];
    const time = e.endsAt === null ? displayTime(e.startsAt) : s.window(displayTime(e.startsAt), displayTime(e.endsAt));
    const showing = open === e.id;
    const plan = schedule.status === 'ready' ? planFor(e, schedule.templates) : [];
    return (
      <View
        key={e.id}
        testID={`event-${e.id}`}
        style={{
          backgroundColor: colors['surface-raised'],
          borderRadius: radius['radius-lg'],
          padding: spacing['space-4'],
          gap: spacing['space-2'],
        }}
      >
        <View style={styles.head}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.label, { color: e.kind === 'match' ? colors['cabai-deep'] : colors['pisang-deep'] }]}>
              {kind.toUpperCase()}
            </Text>
            <Text testID={`event-${e.id}-time`} style={[typography['heading-m'], { color: colors.ink }]}>
              {time}
            </Text>
            {e.title !== null && (
              <Text style={[typography['body-m'], { color: colors['ink-muted'] }]}>{e.title}</Text>
            )}
          </View>
          <Text
            testID={`event-${e.id}-owner`}
            style={[
              typography['body-s'],
              styles.badge,
              {
                color: colors['ink-muted'],
                backgroundColor: colors['surface-sunken'],
                borderRadius: radius['radius-pill'],
              },
            ]}
          >
            {e.owner === 'squad' ? s.squad : s.mine}
          </Text>
        </View>

        <Pressable
          onPress={() => setOpen(showing ? null : e.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showing }}
          testID={`event-${e.id}-plan-toggle`}
        >
          <Text style={[typography['body-m'], { color: colors['kecap-deep'] }]}>
            {showing ? s.hidePlan : s.showPlan}
          </Text>
        </Pressable>
        {showing && (
          <View style={{ gap: spacing['space-2'], marginTop: spacing['space-2'] }}>
            <EventPlan steps={plan} testID={`event-${e.id}-plan`} />
            {e.endsAt === null && (
              <Text style={[typography['body-s'], { color: colors['ink-faint'] }]}>{s.noEndTime}</Text>
            )}
            <Text style={[typography['body-s'], { color: colors['ink-faint'] }]}>{s.planFrom}</Text>
          </View>
        )}

        {editable(e) && (
          <View style={[styles.actions, { gap: spacing['space-4'], marginTop: spacing['space-1'] }]}>
            <Pressable
              onPress={() => remove(e, false)}
              accessibilityRole="button"
              accessibilityLabel={s.removeLabel(`${kind} ${time}`)}
              testID={`event-${e.id}-remove`}
            >
              <Text style={[typography['body-s'], { color: colors['cabai-deep'] }]}>{s.remove}</Text>
            </Pressable>
            {e.seriesId !== null && (
              <Pressable onPress={() => remove(e, true)} accessibilityRole="button" testID={`event-${e.id}-remove-series`}>
                <Text style={[typography['body-s'], { color: colors['cabai-deep'] }]}>{s.removeSeries}</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: spacing['space-4'], paddingTop: spacing['space-4'] }, styles.content]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" testID="schedule-back">
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.common.back}</Text>
        </Pressable>
        <Text style={[typography['display-l'], { color: colors.ink, marginTop: spacing['space-2'] }]}>{s.title}</Text>
        <Text style={[typography['body-m'], { color: colors['ink-muted'], marginTop: spacing['space-2'] }]}>
          {mode === 'coach' ? s.leadCoach : s.lead}
        </Text>

        {mode === 'athlete' && (
          <View style={{ marginTop: spacing['space-4'] }}>
            <ReminderSwitch />
          </View>
        )}

        <View style={{ marginTop: spacing['space-4'] }}>
          {adding ? (
            <EventForm
              today={today}
              title={(mode === 'coach' ? s.add : s.addMine).toUpperCase()}
              onSave={save}
              onCancel={() => setAdding(false)}
            />
          ) : (
            <PushButton
              label={mode === 'coach' ? s.add : s.addMine}
              onPress={() => setAdding(true)}
              fullWidth
              testID="schedule-add"
            />
          )}
        </View>

        {actionError !== null && (
          <Text testID="schedule-action-error" style={[typography['body-m'], { color: colors['cabai-deep'], marginTop: spacing['space-3'] }]}>
            {localised(actionError, t)}
          </Text>
        )}

        <Text style={[typography.label, { color: colors['ink-muted'], marginTop: spacing['space-6'] }]}>{s.next}</Text>
        <View style={{ marginTop: spacing['space-3'], gap: spacing['space-5'] }}>
          {schedule.status === 'loading' && <ActivityIndicator color={colors.pisang} />}
          {schedule.status === 'error' && (
            <Text testID="schedule-error" style={[typography['body-m'], { color: colors['cabai-deep'] }]}>
              {s.loadError} {localised(schedule.message, t)}
            </Text>
          )}
          {schedule.status === 'ready' && days.length === 0 && (
            <Text testID="schedule-empty" style={[typography['body-m'], { color: colors['ink-muted'] }]}>
              {mode === 'coach' ? s.nothingCoach : s.nothing}
            </Text>
          )}
          {days.map((day) => (
            <View key={day} testID={`schedule-day-${day}`} style={{ gap: spacing['space-2'] }}>
              <Text style={[typography['heading-m'], { color: colors.ink }]}>{longDate(day, t)}</Text>
              {events.filter((e) => e.date === day).map(row)}
            </View>
          ))}
        </View>

        <EducationNote testID="schedule-education" />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingBottom: 64 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  badge: { paddingHorizontal: 10, paddingVertical: 2, overflow: 'hidden' },
  actions: { flexDirection: 'row', flexWrap: 'wrap' },
});

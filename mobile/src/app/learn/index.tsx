import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { shortDate } from '@/components/calendar';
import { EducationNote } from '@/components/safeguard-notes';
import type { Week } from '@/lib/learn';
import { useQuizResults } from '@/lib/quiz';
import { useParticipantId } from '@/lib/use-foods';
import { useWeeks } from '@/lib/use-learn';
import { useProgramme } from '@/lib/use-programme';
import { useCheckedWeeks } from '@/lib/weekly-log';
import { canRead, checkInOpen, weekAccess, type WeekAccess } from '@/lib/weekly';
import { useStrings } from '@/i18n';
import { useContent } from '@/i18n/content';
import { useTheme } from '@/theme';

/**
 * The four weeks of the programme, run week by week.
 *
 * Sofia, 25 November: "can the learning section be in tandem with the week
 * that the athlete is on?" So the week the programme is in leads, marked
 * *This week*; the weeks before it stay open to re-read, each saying whether
 * its Sunday check-in is in; the weeks after it are locked and say the day they open. With
 * no programme to follow (a coach, or no first day set) every written week
 * is simply open.
 *
 * A week the programme has not written is locked whatever the date, and
 * shows its number and nothing else -- no theme, no teaser -- because the app
 * will not guess what a week is about on the programme's behalf.
 */
export default function Learn() {
  const router = useRouter();
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const content = useContent();
  const state = useWeeks();
  const programme = useProgramme();
  const participantId = useParticipantId();
  const checked = useCheckedWeeks(participantId);
  const checkedWeeks = checked.status === 'ready' ? checked.weeks : [];
  const quiz = useQuizResults(participantId);
  const quizResults = quiz.status === 'ready' ? quiz.results : [];

  if (state.status === 'loading' || programme.status === 'loading') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.pisang} />
      </SafeAreaView>
    );
  }

  if (state.status === 'error') {
    return (
      <SafeAreaView style={[styles.safe, styles.centre, { backgroundColor: colors.surface }]}>
        <View style={{ padding: spacing['space-6'], gap: spacing['space-2'] }}>
          <Text style={[typography['heading-l'], { color: colors.ink, textAlign: 'center' }]}>
            {t.learn.couldNotLoad}
          </Text>
          <Text style={[typography['body-m'], { color: colors['ink-muted'], textAlign: 'center' }]}>
            {state.message}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // A coach, or an account with no athlete behind it, has no programme week.
  const programmeState = programme.status === 'ready' ? programme.programme : null;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: spacing['space-4'], paddingTop: spacing['space-4'] }, styles.content]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t.learn.backToToday}
          testID="learn-back"
        >
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.learn.todayCaps}</Text>
        </Pressable>

        <Text style={[typography['display-l'], { color: colors.ink, marginTop: spacing['space-2'] }]}>
          {t.learn.title}
        </Text>
        {/* The programme's meal templates: general, the same for everyone. */}
        <Pressable
          onPress={() => router.push('/meals')}
          accessibilityRole="button"
          testID="learn-meals"
          style={({ pressed }) => [
            styles.mealsRow,
            {
              marginTop: spacing['space-4'],
              backgroundColor: pressed ? colors['pisang-tint'] : colors['surface-raised'],
              borderRadius: radius['radius-lg'],
              paddingVertical: spacing['space-3'],
              paddingHorizontal: spacing['space-4'],
            },
          ]}
        >
          <Text style={[typography['heading-m'], { color: colors.ink }]}>{t.meals.cardTitle}</Text>
          <Text style={[typography['heading-m'], { color: colors['air-deep'] }]}>›</Text>
        </Pressable>

        <View style={{ marginTop: spacing['space-6'], gap: spacing['space-3'] }}>
          {ordered(state.weeks, programmeState).map(({ week, access }) => {
            const open = week.unlocked && canRead(access);
            const current = access.state === 'current';
            const done = checkedWeeks.includes(week.weekNumber);
            // Only once the lookup answered: no link onto a check-in that cannot load.
            const due = checked.status === 'ready' && checkInOpen(week.weekNumber, programmeState);
            const score = quizResults.find((r) => r.week === week.weekNumber);
            // The card is a View so the check-in and quiz links can sit in
            // it without nesting one button inside another.
            return (
              <View
                key={week.weekNumber}
                style={{
                  backgroundColor: open
                    ? current
                      ? colors['pisang-tint']
                      : colors['surface-raised']
                    : colors.locked,
                  borderColor: colors.pisang,
                  borderWidth: current ? 2 : 0,
                  borderRadius: radius['radius-lg'],
                  padding: spacing['space-4'],
                  gap: spacing['space-1'],
                }}
              >
                <Pressable
                  disabled={!open}
                  onPress={() => router.push(`/learn/${week.weekNumber}`)}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !open }}
                  accessibilityLabel={
                    week.unlocked
                      ? t.learn.weekOpen(week.weekNumber, content(week.theme))
                      : t.learn.weekNotWritten(week.weekNumber)
                  }
                  testID={`week-${week.weekNumber}`}
                  style={{ gap: spacing['space-1'] }}
                >
                  <View style={styles.eyebrow}>
                    <Text style={[typography.label, { color: colors['ink-muted'] }]}>
                      {t.learn.weekCaps(week.weekNumber)}
                    </Text>
                    {current && (
                      <Text testID={`week-${week.weekNumber}-current`} style={[typography.label, { color: colors['pisang-deep'] }]}>
                        {t.weekly.thisWeek}
                      </Text>
                    )}
                    {access.state === 'past' && week.unlocked && (
                      <Text style={[typography.label, { color: colors['daun-deep'] }]}>
                        {t.weekly.doneCaps}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[typography['heading-l'], { color: open ? colors.ink : colors['ink-faint'] }]}
                  >
                    {/* No theme invented for a week the programme has not written. */}
                    {content(week.theme) ?? t.learn.notWrittenYet}
                  </Text>
                  {open && week.challenge !== null && (
                    <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>
                      {t.learn.challenge(content(week.challenge) ?? week.challenge)}
                    </Text>
                  )}
                  {access.state === 'future' && week.unlocked && (
                    <Text
                      testID={`week-${week.weekNumber}-opens`}
                      style={[typography['body-s'], { color: colors['ink-muted'] }]}
                    >
                      {t.weekly.opensOn(shortDate(access.opensOn, t))}
                    </Text>
                  )}
                </Pressable>
                {due && (
                  <Pressable
                    onPress={() => router.push(`/learn/check/${week.weekNumber}`)}
                    accessibilityRole="button"
                    testID={`week-${week.weekNumber}-check`}
                    hitSlop={6}
                  >
                    <Text
                      style={[
                        typography['body-s'],
                        { color: done ? colors['daun-deep'] : colors['air-deep'] },
                      ]}
                    >
                      {done ? `${t.checkin.statusDone} ✓` : `${t.checkin.statusNotDone} · ${t.checkin.promptCta}`}
                    </Text>
                  </Pressable>
                )}
                {/* The week's quiz score, and the way back into it. Today
                    only asks for the quiz; the score lives here. */}
                {score !== undefined && (
                  <Pressable
                    onPress={() => router.push(`/learn/quiz/${week.weekNumber}`)}
                    accessibilityRole="button"
                    testID={`week-${week.weekNumber}-quiz`}
                    hitSlop={6}
                  >
                    <Text style={[typography['body-s'], { color: colors['air-deep'] }]}>
                      {t.quiz.scoreLine(score.score, score.total)}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>

        <EducationNote testID="learn-education" />
      </ScrollView>
    </SafeAreaView>
  );
}

/** The current week first, then the rest in order. */
function ordered(weeks: Week[], programme: Parameters<typeof weekAccess>[1]) {
  const withAccess = weeks.map((week) => ({ week, access: weekAccess(week.weekNumber, programme) }));
  const current = withAccess.filter((w) => w.access.state === 'current');
  const rest = withAccess.filter((w) => w.access.state !== 'current');
  return [...current, ...rest] as { week: Week; access: WeekAccess }[];
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: 64 },
  eyebrow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  mealsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});

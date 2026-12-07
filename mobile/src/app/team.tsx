import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BadgeGrid } from '@/components/badge-grid';
import { LeaderboardRow } from '@/components/leaderboard-row';
import { RoundelArt, type Roundel } from '@/components/rocket-art';
import { RocketRace } from '@/components/rocket-race';
import { TeamCodeCard } from '@/components/team-code-card';
import { earnedCount } from '@/lib/badges';
import { FUEL_MAX, highest, type RankedFuel } from '@/lib/fuel';
import { MONTH_DAYS, myRow } from '@/lib/team';
import { useTeam } from '@/lib/use-team';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * The team leaderboard.
 *
 * Ranked on logging consistency and nothing else. There is no weight here, no
 * waist, no calf, no diet quality -- the first three because ranking minors on
 * their bodies is a safeguarding failure, the fourth because the programme has
 * not defined the scale and the app will not invent one to sort children by.
 *
 * What it does show is who logged today, which is the half of the mechanic
 * Theo actually asked for: a squad that can see each other's dots nudges each
 * other without the app sending a notification.
 */
export default function Team() {
  const router = useRouter();
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const state = useTeam();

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
        <View style={{ padding: spacing['space-6'], gap: spacing['space-2'] }}>
          <Text style={[typography['heading-l'], { color: colors.ink, textAlign: 'center' }]}>
            {t.team.couldNotLoad}
          </Text>
          <Text style={[typography['body-m'], { color: colors['ink-muted'], textAlign: 'center' }]}>
            {state.message}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const { view } = state;
  const board = view.week;
  const me = myRow(board.rows);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: spacing['space-4'], paddingTop: spacing['space-4'] }, styles.content]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t.learn.backToToday}
          testID="team-back"
        >
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.learn.todayCaps}</Text>
        </Pressable>

        <Text
          style={[typography['display-l'], { color: colors.ink, marginTop: spacing['space-2'] }]}
        >
          {/* No team name invented when the row has not loaded one. */}
          {board.teamName ?? t.team.yourTeam}
        </Text>

        {/* The rocket race first: it is the board Theo asked for to see who
            is best, and it is ranked on finishing the programme. */}
        {view.fuel !== null && view.fuel.length > 0 && <RaceSection rows={view.fuel} />}

        <Text
          testID="team-window"
          style={[
            typography['body-m'],
            { color: colors['ink-muted'], marginTop: view.fuel?.length ? spacing['space-12'] : 0 },
          ]}
        >
          {t.team.rankedOver(board.windowDays)}
        </Text>

        {/* The MVP card. Absent, rather than awarded to whoever sorts first,
            on a week in which nobody has logged anything. */}
        {board.mvp.length > 0 && (
          <View
            testID="mvp"
            style={{
              backgroundColor: colors['pisang-tint'],
              borderRadius: radius['radius-lg'],
              padding: spacing['space-4'],
              marginTop: spacing['space-6'],
              gap: 4,
            }}
          >
            <Text style={[typography.label, { color: colors['ink-muted'] }]}>
              {board.mvp.length > 1 ? t.team.mvpShared : t.team.mvp}
            </Text>
            <Text testID="mvp-name" style={[typography['heading-l'], { color: colors['pisang-deep'] }]}>
              {/* A shared week is shared. Breaking the tie would need a second
                  ranking, and the only figures to hide one in are the ones
                  this screen exists to keep out. */}
              {board.mvp.join(' & ')}
            </Text>
          </View>
        )}

        {/* Player of the month. Shown under the week's so the two read as one
            award at two ranges, and only when somebody has logged. */}
        {view.monthMvp.length > 0 && (
          <View
            testID="month-mvp"
            style={{
              backgroundColor: colors['surface-raised'],
              borderRadius: radius['radius-lg'],
              padding: spacing['space-4'],
              marginTop: spacing['space-3'],
              gap: 4,
            }}
          >
            <Text style={[typography.label, { color: colors['ink-muted'] }]}>
              {view.monthMvp.length > 1
                ? t.team.playerOfShared(MONTH_DAYS)
                : t.team.playerOf(MONTH_DAYS)}
            </Text>
            <Text
              testID="month-mvp-name"
              style={[typography['heading-m'], { color: colors.ink }]}
            >
              {view.monthMvp.join(' & ')}
            </Text>
          </View>
        )}

        <View style={{ marginTop: spacing['space-8'], gap: spacing['space-3'] }}>
          {board.rows.length === 0 ? (
            <Text testID="team-empty" style={[typography['body-m'], { color: colors['ink-muted'] }]}>
              {t.team.noTeammates}
            </Text>
          ) : (
            board.rows.map((row) => (
              <LeaderboardRow
                key={row.participantCode}
                row={row}
                windowDays={board.windowDays}
                testID={`row-${row.participantCode}`}
              />
            ))
          )}
        </View>

        {/* Where the athlete stands, said once in words, because a position in
            a list is easy to miss and this is the line that makes them log. */}
        {me !== null && (
          <Text
            testID="my-standing"
            style={[
              typography['body-m'],
              { color: colors['ink-muted'], marginTop: spacing['space-6'], textAlign: 'center' },
            ]}
          >
            {me.daysLogged === 0
              ? t.team.logToJoin
              : t.team.youAre(t.team.ordinal(me.position), me.daysLogged, board.windowDays)}
          </Text>
        )}

        {/* Bringing a teammate in is a paste into the team chat. */}
        {board.joinCode !== null && (
          <View style={{ marginTop: spacing['space-8'] }}>
            <TeamCodeCard
              code={board.joinCode}
              teamName={board.teamName}
              hint={t.team.someoneMissing}
              testID="team-join-code"
            />
          </View>
        )}

        {view.badges.length > 0 && (
          <View style={{ marginTop: spacing['space-12'], gap: spacing['space-3'] }}>
            <View style={styles.badgeHeader}>
              <Text style={[typography['heading-l'], { color: colors.ink }]}>{t.team.badges}</Text>
              <Text testID="badge-count" style={[typography['body-s'], { color: colors['ink-muted'] }]}>
                {t.team.badgeCount(earnedCount(view.badges), view.badges.length)}
              </Text>
            </View>
            {/* Locked badges stay on screen. A badge nobody can see is not a
                target, and every one of these is earned by logging rather
                than by eating anything in particular. */}
            <BadgeGrid badges={view.badges} testID="badges" />
          </View>
        )}

        {/* Said plainly, because an athlete comparing themselves to a teammate
            deserves to know what is and is not being compared. */}
        <Text
          testID="team-basis"
          style={[
            typography['body-s'],
            {
              color: colors['ink-faint'],
              marginTop: spacing['space-8'],
              textAlign: 'center',
            },
          ]}
        >
          {t.team.rankedNever}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/** One roundel from the board for each way of adding fuel. */
const HOW_ROUNDELS: Roundel[] = ['bolt', 'leaf', 'sprout'];

/**
 * The rocket race: who leads, the rockets, where the athlete stands and how
 * to climb. Theo, 3 December 2026: "Every time you complete a week or
 * reflection or goal you add fuel to the rocket. Making it blast higher.
 * That can be the way of seeing who is the best."
 */
function RaceSection({ rows }: { rows: RankedFuel[] }) {
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const leaders = highest(rows);
  const me = rows.find((r) => r.isMe) ?? null;
  const [howOpen, setHowOpen] = useState(false);

  return (
    <View testID="rocket-section" style={{ marginTop: spacing['space-6'], gap: spacing['space-3'] }}>
      <View style={{ gap: 2 }}>
        <Text style={[typography.label, { color: colors['cabai-deep'] }]}>{t.rocket.raceCaps}</Text>
        <Text style={[typography['heading-l'], { color: colors.ink }]}>{t.rocket.raceTitle}</Text>
      </View>

      {/* Who is flying highest, in words, before the picture. Shared is
          shared, and nobody leads on an empty tank. */}
      {leaders.length > 0 ? (
        <View
          testID="rocket-highest"
          style={{
            backgroundColor: colors['pisang-tint'],
            borderRadius: radius['radius-lg'],
            padding: spacing['space-4'],
            gap: 4,
          }}
        >
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>
            {leaders.length > 1 ? t.rocket.highestShared : t.rocket.highest}
          </Text>
          <Text testID="rocket-highest-name" style={[typography['heading-l'], { color: colors['pisang-deep'] }]}>
            {leaders.join(' & ')}
          </Text>
        </View>
      ) : (
        <Text testID="rocket-none" style={[typography['body-m'], { color: colors['ink-muted'] }]}>
          {t.rocket.noLaunchYet}
        </Text>
      )}

      <RocketRace rows={rows} />

      {me !== null && (
        <View style={{ gap: 2, marginTop: spacing['space-2'] }}>
          <Text
            testID="rocket-standing"
            style={[typography['body-m'], { color: colors.ink, textAlign: 'center' }]}
          >
            {me.fuel === 0
              ? t.rocket.myEmpty
              : t.rocket.myStanding(t.team.ordinal(me.position), me.fuel, FUEL_MAX)}
          </Text>
          {me.fuel > 0 && (
            <Text
              testID="rocket-sources"
              style={[typography['body-s'], { color: colors['ink-muted'], textAlign: 'center' }]}
            >
              {t.rocket.sources(me.weeks, me.goals, me.reflected)}
            </Text>
          )}
        </View>
      )}

      {/* How to climb, a tap away. What the race never counts stays in
          sight, because that is the line that matters. */}
      <Pressable
        onPress={() => setHowOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: howOpen }}
        testID="rocket-how-toggle"
        hitSlop={8}
      >
        <Text style={[typography['body-m'], { color: colors['air-deep'], textAlign: 'center' }]}>
          {howOpen ? t.rocket.howHide : t.rocket.howShow}
        </Text>
      </Pressable>
      {howOpen && (
        <View
          testID="rocket-how"
          style={{
            backgroundColor: colors['surface-raised'],
            borderRadius: radius['radius-lg'],
            padding: spacing['space-4'],
            gap: spacing['space-2'],
          }}
        >
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.rocket.howCaps}</Text>
          {t.rocket.how.map((line, i) => (
            <View key={line} style={styles.howRow}>
              <RoundelArt kind={HOW_ROUNDELS[i] ?? 'bolt'} size={22} />
              <Text style={[typography['body-m'], { color: colors.ink, flex: 1 }]}>{line}</Text>
            </View>
          ))}
        </View>
      )}
      <Text
        testID="rocket-basis"
        style={[typography['body-s'], { color: colors['ink-faint'], textAlign: 'center' }]}
      >
        {t.rocket.basis}
      </Text>
    </View>
  );
}

/** 1st, 2nd, 3rd. Shared positions read the same, which is correct. */
export function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: 64 },
  badgeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  howRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});

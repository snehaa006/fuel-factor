import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { shortDate } from '@/components/calendar';
import { EducationNote } from '@/components/safeguard-notes';
import { GapBars, roomColour } from '@/components/gap-bars';
import type { GapAnalysis, GapReader } from '@/lib/gaps';
import { useStrings } from '@/i18n';
import { useTheme } from '@/theme';

export type GapReportProps = {
  analysis: GapAnalysis;
  /**
   * Who is reading. The charts are the same; the one sentence that tells the
   * reader what to do about a missing weight is not -- an athlete asks their
   * coach, a coach is the one who adds it -- and neither is the wording of a
   * day under the band: the coach's "below it", the athlete's "room to add".
   */
  reader: GapReader;
  testID?: string;
};

/**
 * The gap analysis itself: the window, one bar chart per nutrient against the
 * programme's band, and the legend.
 *
 * Shared by the athlete's own screen and the coach's view of one athlete, so
 * the two can never draw the same fortnight differently. The athlete's screen
 * and the coach's differ only in what is around this -- the header, the
 * mascot, the way back.
 */
export function GapReport({ analysis, reader, testID = 'gaps' }: GapReportProps) {
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const [keyOpen, setKeyOpen] = useState(false);
  const logged = analysis.days.length;
  // Read as dates, not as `2026-11-01`: nobody should have to parse ISO.
  const from = shortDate(analysis.from, t);
  const to = shortDate(analysis.to, t);

  return (
    <View testID={testID}>
      <Text
        testID={`${testID}-window`}
        style={[typography['body-s'], { color: colors['ink-muted'], marginTop: spacing['space-4'] }]}
      >
        {logged === 0
          ? t.gaps.noDaysBetween(from, to)
          : t.gaps.daysBetween(logged, from, to)}
      </Text>

      <View style={{ marginTop: spacing['space-4'], gap: spacing['space-3'] }}>
        {analysis.gaps.map((gap) => (
          <GapBars key={gap.nutrient} gap={gap} reader={reader} testID={`gap-${gap.nutrient}`} />
        ))}
      </View>

      {analysis.weightKg === null && (
        <Text
          testID={`${testID}-no-weight`}
          style={[typography['body-m'], { color: colors['ink-muted'], marginTop: spacing['space-4'] }]}
        >
          {/* Both bands are per kilogram, so without a weight there is no
              band to compare anything against. Said once, here, rather than
              under each chart. */}
          {reader === 'athlete'
            ? t.gaps.noWeightAthlete
            : t.gaps.noWeightCoach}
        </Text>
      )}

      {/* The legend, because three fills and a hollow bar is three things to
          learn and the charts are worth nothing if they are misread. One tap
          away, for whoever needs it, rather than a card under every visit. */}
      <Pressable
        onPress={() => setKeyOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: keyOpen }}
        testID={`${testID}-key-toggle`}
        style={{ marginTop: spacing['space-4'], paddingVertical: spacing['space-2'] }}
      >
        <Text style={[typography['body-s'], { color: colors['air-deep'] }]}>
          {keyOpen ? t.gaps.hideKey : t.gaps.howToRead}
        </Text>
      </Pressable>
      {keyOpen && (
        <View
          testID={`${testID}-key`}
          style={{
            backgroundColor: colors['surface-raised'],
            borderRadius: radius['radius-lg'],
            padding: spacing['space-4'],
            gap: spacing['space-2'],
          }}
        >
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.gaps.readingTheCharts}</Text>
          <Key colour={colors.daun} text={t.gaps.inside} />
          <Key
            colour={roomColour(reader, colors)}
            text={reader === 'athlete' ? t.gaps.roomToAdd : t.gaps.below}
          />
          <Key colour={colors.pisang} text={t.gaps.above} />
          <Key colour={null} text={t.gaps.notEnough} />
        </View>
      )}

      <EducationNote testID={`${testID}-education`} />
    </View>
  );
}

/** One row of the legend. A hollow swatch for the unjudged days. */
function Key({ colour, text }: { colour: string | null; text: string }) {
  const { colors, radius, typography } = useTheme();
  return (
    <View style={styles.key}>
      <View
        style={{
          width: 14,
          height: 14,
          borderRadius: radius['radius-sm'],
          backgroundColor: colour ?? 'transparent',
          borderWidth: colour === null ? 1.5 : 0,
          borderColor: colors['ink-faint'],
          borderStyle: colour === null ? 'dashed' : 'solid',
        }}
      />
      <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  key: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

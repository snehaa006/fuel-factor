import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { Rocket } from '@/components/rocket';
import { ART, PlumeArt, SHUTTLE_VIEW } from '@/components/rocket-art';
import { RocketSky } from '@/components/rocket-sky';
import { useStrings } from '@/i18n';
import { altitude, FUEL_MAX, stageOf, type RankedFuel } from '@/lib/fuel';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { useTheme } from '@/theme';

export type RocketRaceProps = {
  /** The squad, ranked: highest rocket first. */
  rows: RankedFuel[];
  testID?: string;
};

const SKY_HEIGHT = 340;
const CLOUD_HEIGHT = 64;
/** The pad: where a rocket with an empty tank sits, in the smoke. */
const PAD = CLOUD_HEIGHT * 0.42;
/** Room above the highest rocket for the orbit line and its label. */
const TOP = 30;
/** A lane is never narrower than this; past it, the race scrolls sideways. */
const MIN_LANE = 72;

/**
 * The rocket race: every athlete's rocket side by side, as high as their
 * fuel has taken it, highest first.
 *
 * Lanes run left to right in rank order, so the board reads as a staircase
 * down from the leader. Each rocket climbs to its height when the screen
 * opens, one after another, trailing smoke from the pad -- the race replayed
 * every visit, which is what makes "who is the best" a thing to watch rather
 * than a number to read. A rocket on an empty tank sits on the pad, engines
 * off, in the launch smoke.
 *
 * A squad wider than the phone scrolls sideways rather than shrinking every
 * rocket to a speck.
 */
export function RocketRace({ rows, testID = 'rocket-race' }: RocketRaceProps) {
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const [width, setWidth] = useState(0);

  const lanes = Math.max(rows.length, 1);
  const laneWidth = width === 0 ? MIN_LANE : Math.max(MIN_LANE, width / lanes);
  const skyWidth = laneWidth * lanes;
  const rocketWidth = Math.min(54, laneWidth * 0.6);

  return (
    <View testID={testID} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView
          horizontal
          scrollEnabled={skyWidth > width + 1}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ minWidth: width }}
        >
          <View>
            <RocketSky
              width={skyWidth}
              height={SKY_HEIGHT}
              cloudHeight={CLOUD_HEIGHT}
              style={{ borderRadius: radius['radius-lg'] }}
            >
              {/* Orbit: the top of the race, where a full tank ends up. */}
              <View
                pointerEvents="none"
                style={[styles.orbit, { top: TOP - 8, borderColor: ART.cream }]}
              />
              <Text
                style={[
                  typography.label,
                  styles.orbitLabel,
                  { top: TOP - 16, color: ART.cream, backgroundColor: ART.sky, right: spacing['space-3'] },
                ]}
              >
                {t.rocket.orbitCaps}
              </Text>

              {rows.map((row, i) => (
                <Lane
                  key={row.participantCode}
                  row={row}
                  index={i}
                  laneWidth={laneWidth}
                  rocketWidth={rocketWidth}
                />
              ))}
            </RocketSky>

            {/* Who each rocket is, under its lane. */}
            <View style={{ flexDirection: 'row', marginTop: spacing['space-2'] }}>
              {rows.map((row) => (
                <View
                  key={row.participantCode}
                  testID={`rocket-lane-${row.participantCode}`}
                  accessible
                  accessibilityLabel={t.rocket.rocketLabel(
                    row.isMe ? `${row.name} (${t.rocket.you})` : row.name,
                    row.fuel,
                    FUEL_MAX,
                    t.rocket.stages[stageOf(row.fuel)]
                  )}
                  style={{ width: laneWidth, alignItems: 'center', gap: 2, paddingHorizontal: 2 }}
                >
                  <Text
                    style={[
                      typography.label,
                      {
                        color: row.position === 1 && row.fuel > 0 ? colors['pisang-deep'] : colors['ink-muted'],
                      },
                    ]}
                  >
                    {t.team.ordinal(row.position)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      typography['heading-m'],
                      // Five or more lanes on a phone: a size that fits a name.
                      laneWidth < 90 && styles.narrowName,
                      { color: row.isMe ? colors['cabai-deep'] : colors.ink, maxWidth: laneWidth - 4 },
                    ]}
                  >
                    {row.name}
                  </Text>
                  {row.isMe && (
                    <Text
                      style={[
                        typography.label,
                        styles.youTag,
                        { color: colors['on-bright'], backgroundColor: colors.pisang },
                      ]}
                    >
                      {t.rocket.you}
                    </Text>
                  )}
                  <Text
                    testID={`rocket-fuel-${row.participantCode}`}
                    style={[typography['body-s'], { color: colors['ink-muted'] }]}
                  >
                    {t.rocket.fuelShort(row.fuel, FUEL_MAX)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function Lane({
  row,
  index,
  laneWidth,
  rocketWidth,
}: {
  row: RankedFuel;
  index: number;
  laneWidth: number;
  rocketWidth: number;
}) {
  const reduceMotion = useReduceMotion();
  const target = altitude(row.fuel);
  const progress = useSharedValue(reduceMotion ? target : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = target;
      return;
    }
    progress.value = withDelay(
      250 + index * 220,
      withTiming(target, { duration: 1500 + target * 900, easing: Easing.out(Easing.cubic) })
    );
  }, [index, progress, reduceMotion, target]);

  const bodyHeight = (rocketWidth / SHUTTLE_VIEW.width) * SHUTTLE_VIEW.height;
  const travel = SKY_HEIGHT - PAD - bodyHeight - TOP;
  const flying = row.fuel > 0;

  return (
    <View pointerEvents="none" style={[styles.lane, { left: index * laneWidth, width: laneWidth }]}>
      {flying && (
        <Trail progress={progress} travel={travel} width={rocketWidth * 0.5} id={`plume-${row.participantCode}`} />
      )}
      <Climb progress={progress} travel={travel} top={SKY_HEIGHT - PAD - bodyHeight}>
        <Rocket width={rocketWidth} firing={flying} hover={flying} />
      </Climb>
    </View>
  );
}

/** Holds the rocket's body bottom at its height; the flames hang below it. */
function Climb({
  progress,
  travel,
  top,
  children,
}: {
  progress: SharedValue<number>;
  travel: number;
  /** Where the rocket's body starts when it is on the pad. */
  top: number;
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -progress.value * travel }],
  }));
  return <Animated.View style={[styles.climb, { top }, style]}>{children}</Animated.View>;
}

/** The smoke a rocket leaves between the pad and where it is now. */
function Trail({
  progress,
  travel,
  width,
  id,
}: {
  progress: SharedValue<number>;
  travel: number;
  width: number;
  id: string;
}) {
  const style = useAnimatedStyle(() => ({ height: Math.max(0, progress.value * travel) }));
  return (
    <Animated.View style={[styles.trail, { width, bottom: PAD }, style]}>
      <PlumeArt id={id} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  lane: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center' },
  climb: { position: 'absolute', alignItems: 'center' },
  trail: { position: 'absolute' },
  orbit: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 0,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    opacity: 0.4,
  },
  orbitLabel: { position: 'absolute', paddingHorizontal: 6, overflow: 'hidden' },
  narrowName: { fontSize: 15, lineHeight: 20 },
  youTag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
});

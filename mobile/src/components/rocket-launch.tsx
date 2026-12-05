import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { PushButton } from '@/components/push-button';
import { Rocket } from '@/components/rocket';
import { ART, PlumeArt, SHUTTLE_VIEW } from '@/components/rocket-art';
import { RocketSky } from '@/components/rocket-sky';
import { StackCard } from '@/components/stack-card';
import { useStrings } from '@/i18n';
import { altitude, FUEL_MAX, stageOf } from '@/lib/fuel';
import type { FuelLaunch } from '@/lib/use-fuel-launch';
import { useReduceMotion } from '@/lib/use-reduce-motion';
import { useTheme } from '@/theme';

export type RocketLaunchProps = {
  /** The launch to show, or null for none. */
  launch: FuelLaunch | null;
  onClose: () => void;
  /** Where "See the rocket race" goes. Left out, the button is not offered. */
  onSeeRace?: () => void;
  testID?: string;
};

const SKY_HEIGHT = 380;
const CLOUD_HEIGHT = 70;
const PAD = CLOUD_HEIGHT * 0.42;
const TOP = 24;
const ROCKET_WIDTH = 78;

/** The beats of a launch, in ms. */
const IGNITE = 650;
const CLIMB = 1900;

/**
 * Fuel going in, and the rocket going up.
 *
 * Shown the moment an athlete finishes something that fuels their rocket --
 * a week's check-in, a week's challenge, the reflection. The engines light
 * and the stack shakes on the pad while the launch clouds puff out and the
 * fuel gauge fills its new segment, then the rocket blasts off and climbs to
 * its new height while the stars rush past -- higher with every load -- and
 * settles into a hover with the fuel it gained and the stage it has reached.
 *
 * Reduced motion sees the end of that: the rocket at its new height, the
 * gauge full to it, the words. Nothing moves.
 */
export function RocketLaunch({ launch, onClose, onSeeRace, testID = 'rocket-launch' }: RocketLaunchProps) {
  if (launch === null) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Scene launch={launch} onClose={onClose} onSeeRace={onSeeRace} testID={testID} />
    </Modal>
  );
}

type Phase = 'ignite' | 'climb' | 'cruise';

function Scene({
  launch,
  onClose,
  onSeeRace,
  testID,
}: {
  launch: FuelLaunch;
  onClose: () => void;
  onSeeRace?: () => void;
  testID: string;
}) {
  const { colors, spacing, typography } = useTheme();
  const t = useStrings();
  const reduceMotion = useReduceMotion();
  const { width: screen } = useWindowDimensions();
  const width = Math.min(360, screen - 32);

  const to = altitude(launch.to);
  const [played, setPhase] = useState<Phase>('ignite');
  // Reduced motion is read asynchronously, so it can arrive after the launch
  // has started; it wins whenever it is on.
  const phase: Phase = reduceMotion ? 'cruise' : played;

  // Every launch lifts off the pad, so every one is a blast-off, and climbs
  // to the rocket's new height: higher with every load. The gauge keeps the
  // count of what was there before.
  const progress = useSharedValue(reduceMotion ? to : 0);
  const rush = useSharedValue(0);
  const ignition = useSharedValue(0);
  const gauge = useSharedValue(reduceMotion ? launch.to : launch.from);
  const words = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      // The end of the launch, at once.
      for (const v of [progress, rush, ignition, gauge, words]) cancelAnimation(v);
      progress.value = to;
      gauge.value = launch.to;
      words.value = 1;
      rush.value = 0;
      ignition.value = 0;
      return;
    }
    const buzz = (f: () => Promise<void>) => f().catch(() => {});
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));

    ignition.value = withSequence(
      withTiming(1, { duration: IGNITE * 0.6, easing: Easing.out(Easing.quad) }),
      withTiming(0.2, { duration: CLIMB, easing: Easing.inOut(Easing.quad) })
    );
    gauge.value = withTiming(launch.to, { duration: IGNITE, easing: Easing.out(Easing.quad) });
    progress.value = withDelay(IGNITE, withTiming(to, { duration: CLIMB, easing: Easing.inOut(Easing.cubic) }));
    rush.value = withDelay(
      IGNITE,
      withSequence(
        withTiming(1, { duration: CLIMB * 0.6, easing: Easing.in(Easing.quad) }),
        withTiming(1.4, { duration: CLIMB * 0.4, easing: Easing.out(Easing.quad) })
      )
    );
    words.value = withDelay(IGNITE + CLIMB - 200, withTiming(1, { duration: 400 }));

    const climbing = setTimeout(() => setPhase('climb'), IGNITE);
    const settled = setTimeout(() => {
      setPhase('cruise');
      buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    }, IGNITE + CLIMB);
    return () => {
      clearTimeout(climbing);
      clearTimeout(settled);
    };
  }, [gauge, ignition, launch.to, progress, reduceMotion, rush, to, words]);

  const bodyHeight = (ROCKET_WIDTH / SHUTTLE_VIEW.width) * SHUTTLE_VIEW.height;
  const travel = SKY_HEIGHT - PAD - bodyHeight - TOP;

  const climb = useAnimatedStyle(() => ({ transform: [{ translateY: -progress.value * travel }] }));
  const trail = useAnimatedStyle(() => ({ height: Math.max(0, progress.value * travel) }));
  const fade = useAnimatedStyle(() => ({
    opacity: words.value,
    transform: [{ translateY: (1 - words.value) * 12 }],
  }));

  const added = Math.max(0, launch.to - launch.from);
  const reason = t.rocket.launch[launch.reason];
  const stage = t.rocket.stages[stageOf(launch.to)];

  return (
    <View style={styles.host} accessibilityViewIsModal testID={testID}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.langit, opacity: 0.72 }]} />
      <StackCard color={ART.sky} shadow={colors['air-deep']} border={colors.ink} style={{ width }}>
        <RocketSky
          width={width - 3}
          height={SKY_HEIGHT}
          cloudHeight={CLOUD_HEIGHT}
          rush={rush}
          ignition={ignition}
          style={styles.skyCorners}
        >
          <Gauge value={gauge} total={FUEL_MAX} />

          <View pointerEvents="none" style={[styles.centre, { width: width - 3 }]}>
            {launch.to > 0 && (
              <Animated.View style={[styles.trail, { width: ROCKET_WIDTH * 0.5, bottom: PAD }, trail]}>
                <PlumeArt id={`${testID}-plume`} />
              </Animated.View>
            )}
            <Animated.View style={[styles.climb, { top: SKY_HEIGHT - PAD - bodyHeight }, climb]}>
              <Rocket
                width={ROCKET_WIDTH}
                firing
                thrust={phase === 'cruise' ? 'cruise' : 'full'}
                hover={phase === 'cruise'}
                testID={`${testID}-rocket`}
              />
            </Animated.View>
          </View>

          <Animated.View style={[styles.words, fade]}>
            <Text testID={`${testID}-plus`} style={[typography['display-l'], { color: ART.yellow }]}>
              {t.rocket.launch.plusFuel(added || 1)}
            </Text>
            <Text testID={`${testID}-reason`} style={[typography['heading-m'], { color: ART.cream }]}>
              {reason}
            </Text>
          </Animated.View>
        </RocketSky>

        <View style={{ padding: spacing['space-4'], gap: spacing['space-3'] }}>
          <Text
            testID={`${testID}-stage`}
            style={[typography['body-l'], { color: ART.cream, textAlign: 'center' }]}
          >
            {t.rocket.launch.nowAt(stage, launch.to, FUEL_MAX)}
          </Text>
          {onSeeRace && (
            <PushButton
              label={t.rocket.launch.seeRace}
              fullWidth
              testID={`${testID}-see-race`}
              onPress={onSeeRace}
            />
          )}
          <PushButton
            label={t.rocket.launch.keepGoing}
            variant="ghost"
            fullWidth
            testID={`${testID}-close`}
            onPress={onClose}
          />
        </View>
      </StackCard>
    </View>
  );
}

/**
 * The tank, on the left of the sky: one segment per load, bottom to top,
 * filling to the new total. The segment just added pops as it fills.
 */
function Gauge({ value, total }: { value: SharedValue<number>; total: number }) {
  return (
    <View pointerEvents="none" style={styles.gauge}>
      {Array.from({ length: total }, (_, i) => total - 1 - i).map((i) => (
        <Segment key={i} index={i} value={value} />
      ))}
    </View>
  );
}

function Segment({ index, value }: { index: number; value: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // 0 while empty, 1 once full, in between while it is filling.
    const fill = Math.max(0, Math.min(1, value.value - index));
    return {
      backgroundColor: fill > 0.5 ? ART.yellow : 'transparent',
      transform: [{ scale: 1 + Math.sin(fill * Math.PI) * 0.35 }],
    };
  });
  return <Animated.View style={[styles.segment, { borderColor: ART.yellow }, style]} />;
}

const styles = StyleSheet.create({
  host: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  skyCorners: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  centre: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center' },
  climb: { position: 'absolute', alignItems: 'center' },
  trail: { position: 'absolute' },
  words: { position: 'absolute', top: 18, right: 16, alignItems: 'flex-end', gap: 2 },
  gauge: { position: 'absolute', left: 14, top: 40, gap: 5 },
  segment: { width: 16, height: 12, borderRadius: 4, borderWidth: 1.5 },
});

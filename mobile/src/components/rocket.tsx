import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { FlameArt, NOZZLES, SHUTTLE_VIEW, ShuttleArt } from '@/components/rocket-art';
import { useReduceMotion } from '@/lib/use-reduce-motion';

export type RocketProps = {
  /** Width of the stack in px; the height follows the drawing. */
  width: number;
  /** Engines lit. A rocket on the pad with no fuel has none. */
  firing?: boolean;
  /**
   * The engines at full thrust: longer flames and a shake, for the moment of
   * a launch. Anything else flies at cruise.
   */
  thrust?: 'cruise' | 'full';
  /** Hover gently while flying. Off for a rocket sitting on the pad. */
  hover?: boolean;
  style?: ViewStyle;
  testID?: string;
};

/** How long a flame is, as a share of the stack's height, at each thrust. */
const FLAME = { cruise: 0.32, full: 0.55 } as const;

/**
 * The rocket, flying.
 *
 * The flames are three separate pieces hung from the engines and scaled from
 * their top edge, each flickering at its own rate so the three never pulse in
 * step -- engines in step read as a sprite, out of step as fire. At full
 * thrust the flames stretch and the stack shakes, which is what makes a
 * launch read as force rather than as a picture being moved.
 *
 * **Reduced motion gets a still rocket**: lit flames at their resting length,
 * no flicker, no hover, no shake.
 */
export function Rocket({ width, firing = true, thrust = 'cruise', hover = true, style, testID }: RocketProps) {
  const reduceMotion = useReduceMotion();
  const scale = width / SHUTTLE_VIEW.width;
  const height = SHUTTLE_VIEW.height * scale;
  const flameLength = height * FLAME[thrust];

  const bob = useSharedValue(0);
  const shake = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion || !hover) {
      cancelAnimation(bob);
      bob.value = 0;
      return;
    }
    bob.value = withRepeat(
      withSequence(
        withTiming(-3, { duration: 1300, easing: Easing.inOut(Easing.sin) }),
        withTiming(3, { duration: 1300, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
    return () => cancelAnimation(bob);
  }, [bob, hover, reduceMotion]);

  useEffect(() => {
    if (reduceMotion || thrust !== 'full' || !firing) {
      cancelAnimation(shake);
      shake.value = 0;
      return;
    }
    shake.value = withRepeat(
      withSequence(withTiming(-1.2, { duration: 45 }), withTiming(1.2, { duration: 45 })),
      -1,
      true
    );
    return () => cancelAnimation(shake);
  }, [firing, reduceMotion, shake, thrust]);

  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }, { translateX: shake.value }],
  }));

  return (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      style={[{ width, height: height + (firing ? flameLength : 0) }, style, body]}
    >
      {firing &&
        (['left', 'right', 'main'] as const).map((engine, i) => {
          const nozzle = NOZZLES[engine];
          const w = nozzle.width * scale;
          // The boosters burn a little shorter than the orbiter's engines.
          const length = flameLength * (engine === 'main' ? 1 : 0.82);
          return (
            <Flame
              key={engine}
              width={w}
              length={length}
              period={[140, 170, 115][i]}
              still={reduceMotion}
              style={{ left: nozzle.x * scale - w / 2, top: nozzle.y * scale - 1 }}
            />
          );
        })}
      <View style={StyleSheet.absoluteFill}>
        <ShuttleArt width={width} />
      </View>
    </Animated.View>
  );
}

function Flame({
  width,
  length,
  period,
  still,
  style,
}: {
  width: number;
  length: number;
  period: number;
  still: boolean;
  style: ViewStyle;
}) {
  const flicker = useSharedValue(1);

  useEffect(() => {
    if (still) {
      cancelAnimation(flicker);
      flicker.value = 1;
      return;
    }
    flicker.value = withRepeat(
      withSequence(
        withTiming(0.78, { duration: period, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.12, { duration: period * 1.3, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );
    return () => cancelAnimation(flicker);
  }, [flicker, period, still]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ scaleY: flicker.value }, { scaleX: 0.94 + (flicker.value - 0.78) * 0.18 }],
  }));

  return (
    <Animated.View
      style={[styles.flame, { width, height: length, transformOrigin: 'top' }, style, animated]}
    >
      <FlameArt width={width} height={length} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flame: { position: 'absolute' },
});

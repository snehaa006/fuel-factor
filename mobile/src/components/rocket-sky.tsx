import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { ART, CloudsArt, RoundelArt, StarArt, type Roundel } from '@/components/rocket-art';
import { useReduceMotion } from '@/lib/use-reduce-motion';

/**
 * Where the stars and roundels sit, as fractions of the sky, so a sky of any
 * size is the same sky. Fixed rather than random: a screen that rearranges
 * its stars on every visit reads as noise, and a test can find them.
 */
const STARS = [
  { x: 0.08, y: 0.08, size: 12 },
  { x: 0.9, y: 0.06, size: 14 },
  { x: 0.62, y: 0.16, size: 9 },
  { x: 0.24, y: 0.3, size: 10 },
  { x: 0.82, y: 0.36, size: 12 },
  { x: 0.45, y: 0.05, size: 8 },
  { x: 0.05, y: 0.52, size: 9 },
  { x: 0.95, y: 0.58, size: 8 },
] as const;

const DOTS = [
  { x: 0.16, y: 0.18, r: 3, color: ART.yellow },
  { x: 0.74, y: 0.26, r: 3.5, color: ART.orange },
  { x: 0.36, y: 0.46, r: 2.5, color: ART.green },
  { x: 0.88, y: 0.48, r: 3, color: ART.yellow },
  { x: 0.12, y: 0.68, r: 3.5, color: ART.orange },
  { x: 0.56, y: 0.62, r: 2.5, color: ART.teal },
] as const;

const ROUNDELS: { x: number; y: number; kind: Roundel }[] = [
  // Clear of the launch's fuel gauge, down the left edge.
  { x: 0.2, y: 0.42, kind: 'bolt' },
  { x: 0.92, y: 0.2, kind: 'sprout' },
  { x: 0.9, y: 0.74, kind: 'leaf' },
];

export type RocketSkyProps = {
  width: number;
  height: number;
  /**
   * 0 to 1: how fast the sky is going past. The stars slide down as a rocket
   * climbs, which is what sells the climb when the rocket itself stays in
   * frame. Optional; a still sky without it.
   */
  rush?: SharedValue<number>;
  /** Draw the launch clouds along the bottom. */
  clouds?: boolean;
  /** The clouds' height, in px. */
  cloudHeight?: number;
  /** The clouds' puff, 0 to 1, for an ignition. Billows gently without it. */
  ignition?: SharedValue<number>;
  children?: React.ReactNode;
  style?: ViewStyle;
  testID?: string;
};

/**
 * The navy sky from the board: four-point stars that twinkle, coloured dots,
 * the nutrient roundels drifting, and the launch clouds billowing along the
 * bottom. Everything here is decoration and hidden from the screen reader;
 * whatever sits in it says what it means.
 */
export function RocketSky({
  width,
  height,
  rush,
  clouds = true,
  cloudHeight = 56,
  ignition,
  children,
  style,
  testID,
}: RocketSkyProps) {
  const reduceMotion = useReduceMotion();
  const fallback = useSharedValue(0);
  const speed = rush ?? fallback;

  const field = useAnimatedStyle(() => ({
    transform: [{ translateY: speed.value * height * 0.35 }],
  }));

  return (
    <View testID={testID} style={[styles.sky, { width, height, backgroundColor: ART.sky }, style]}>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, field]}
      >
        {/* Twice over, the second copy a sky-height above, so a rush that
            slides the field down never shows an empty top. */}
        {[0, -height].map((offset) => (
          <View key={offset} style={[StyleSheet.absoluteFill, { top: offset }]}>
            {DOTS.map((d, i) => (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  left: d.x * width - d.r,
                  top: d.y * height - d.r,
                  width: d.r * 2,
                  height: d.r * 2,
                  borderRadius: d.r,
                  backgroundColor: d.color,
                }}
              />
            ))}
            {STARS.map((s, i) => (
              <Twinkle
                key={i}
                delay={i * 330}
                still={reduceMotion}
                style={{ position: 'absolute', left: s.x * width - s.size / 2, top: s.y * height - s.size / 2 }}
              >
                <StarArt size={s.size} />
              </Twinkle>
            ))}
            {ROUNDELS.map((r, i) => (
              <Drift
                key={r.kind}
                delay={i * 700}
                still={reduceMotion}
                style={{ position: 'absolute', left: r.x * width - 11, top: r.y * height - 11 }}
              >
                <RoundelArt kind={r.kind} size={22} />
              </Drift>
            ))}
          </View>
        ))}
      </Animated.View>

      {children}

      {clouds && (
        <Billow
          ignition={ignition}
          still={reduceMotion}
          style={{ position: 'absolute', left: -width * 0.04, bottom: -cloudHeight * 0.18 }}
        >
          <CloudsArt width={width * 1.08} height={cloudHeight} />
        </Billow>
      )}
    </View>
  );
}

function Twinkle({
  delay,
  still,
  style,
  children,
}: {
  delay: number;
  still: boolean;
  style: ViewStyle;
  children: React.ReactNode;
}) {
  const glow = useSharedValue(1);
  useEffect(() => {
    if (still) {
      cancelAnimation(glow);
      glow.value = 1;
      return;
    }
    glow.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(0.35, { duration: 900, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) })
        ),
        -1
      )
    );
    return () => cancelAnimation(glow);
  }, [delay, glow, still]);
  const animated = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.8 + glow.value * 0.2 }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

function Drift({
  delay,
  still,
  style,
  children,
}: {
  delay: number;
  still: boolean;
  style: ViewStyle;
  children: React.ReactNode;
}) {
  const float = useSharedValue(0);
  useEffect(() => {
    if (still) {
      cancelAnimation(float);
      float.value = 0;
      return;
    }
    float.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
          withTiming(-1, { duration: 2400, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        true
      )
    );
    return () => cancelAnimation(float);
  }, [delay, float, still]);
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: float.value * 4 }, { rotate: `${float.value * 8}deg` }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

function Billow({
  ignition,
  still,
  style,
  children,
}: {
  ignition?: SharedValue<number>;
  still: boolean;
  style: ViewStyle;
  children: React.ReactNode;
}) {
  const breathe = useSharedValue(0);
  const fallback = useSharedValue(0);
  const puff = ignition ?? fallback;
  useEffect(() => {
    if (still) {
      cancelAnimation(breathe);
      breathe.value = 0;
      return;
    }
    breathe.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.sin) })
      ),
      -1
    );
    return () => cancelAnimation(breathe);
  }, [breathe, still]);
  const animated = useAnimatedStyle(() => ({
    transform: [
      { scaleX: 1 + breathe.value * 0.02 + puff.value * 0.08 },
      { scaleY: 1 + breathe.value * 0.06 + puff.value * 0.45 },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[style, { transformOrigin: 'bottom' }, animated]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sky: { overflow: 'hidden', position: 'relative' },
});

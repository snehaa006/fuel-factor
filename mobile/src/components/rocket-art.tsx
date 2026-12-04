import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { palette } from '@/theme/tokens';

/**
 * The rocket, drawn after Theo's brand board (`design-system/brand/
 * brand-board.jpg`): a shuttle stack on a navy sky -- the orange external
 * tank, two cream boosters with ringed bodies and pointed caps, the cream
 * orbiter with its teal nose and teal wing edges, every part outlined in the
 * sky's navy -- climbing out of layered orange and yellow exhaust, with
 * stars and nutrient roundels around it.
 *
 * Vector rather than cut from the board, so the flame, the clouds and the
 * rocket can move separately: the board is one flat raster with all three
 * fused. It is an illustration in the logo's style, not the logo -- there is
 * no wordmark and no roundel, and the brand rule that the app never composes
 * a lockup stands.
 *
 * Board colours only, from the palette, in both themes: the art is the art
 * whichever theme the phone is in, as the icon is.
 */

const C = palette.light;
export const ART = {
  sky: C.langit,
  cream: C.santan,
  orange: C.cabai,
  rust: C['cabai-deep'],
  yellow: C.pisang,
  teal: C.air,
  tealDark: C['air-edge'],
  green: C.daun,
  shade: C.gula,
  line: C.langit,
} as const;

/** The stack's own box. Every coordinate below is in it. */
export const SHUTTLE_VIEW = { width: 100, height: 160 } as const;

/**
 * Where each engine's flame hangs from, in `SHUTTLE_VIEW` units: the orbiter's
 * three main engines as one, and the two boosters' nozzles.
 */
export const NOZZLES = {
  main: { x: 50, y: 157, width: 16 },
  left: { x: 28, y: 150, width: 12 },
  right: { x: 72, y: 150, width: 12 },
} as const;

const STROKE = 1.6;

function Booster({ cx }: { cx: number }) {
  const l = cx - 6;
  const r = cx + 6;
  return (
    <G>
      {/* The bell at the foot, drawn first so the body sits over its top. */}
      <Path
        d={`M${l + 1} 138 L${r - 1} 138 L${r + 1.5} 150 L${l - 1.5} 150 Z`}
        fill={ART.cream}
        stroke={ART.line}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
      <Line x1={l} y1={144} x2={r} y2={144} stroke={ART.line} strokeOpacity={0.45} strokeWidth={0.9} />
      {/* Body and pointed cap in one outline. */}
      <Path
        d={`M${cx} 20 C${cx + 3.5} 21 ${r} 30 ${r} 40 L${r} 138 L${l} 138 L${l} 40 C${l} 30 ${cx - 3.5} 21 ${cx} 20 Z`}
        fill={ART.cream}
        stroke={ART.line}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
      {/* The shaded side, which is what makes a flat cream tube round. */}
      <Rect x={r - 3.2} y={38} width={2.4} height={99} rx={1} fill={ART.shade} opacity={0.28} />
      {[40, 58, 78, 98, 118].map((y) => (
        <Line key={y} x1={l} y1={y} x2={r} y2={y} stroke={ART.line} strokeOpacity={0.55} strokeWidth={0.9} />
      ))}
      <Rect x={cx - 0.9} y={45} width={1.8} height={4} rx={0.9} fill={ART.line} opacity={0.7} />
    </G>
  );
}

/** The shuttle stack, still. The engines' flames are drawn by whoever animates them. */
export function ShuttleArt({ width }: { width: number }) {
  const height = (width / SHUTTLE_VIEW.width) * SHUTTLE_VIEW.height;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${SHUTTLE_VIEW.width} ${SHUTTLE_VIEW.height}`}>
      {/* The external tank, behind everything. */}
      <Path
        d="M50 2 C58 3 63 16 63 30 L63 128 Q63 133 58 133 L42 133 Q37 133 37 128 L37 30 C37 16 42 3 50 2 Z"
        fill={ART.orange}
        stroke={ART.line}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
      <Path d="M41 24 C41.5 16 44.5 8 48 5 C45.5 12 44 20 44 28 L44 126 L41 126 Z" fill={ART.yellow} opacity={0.55} />
      <Rect x={56.5} y={24} width={5.5} height={104} rx={2} fill={ART.rust} opacity={0.35} />
      {[34, 64, 96].map((y) => (
        <Line key={y} x1={37.8} y1={y} x2={62.2} y2={y} stroke={ART.line} strokeOpacity={0.3} strokeWidth={0.8} />
      ))}

      <Booster cx={28} />
      <Booster cx={72} />

      {/* The orbiter's wings: a delta each side, cream with a teal leading edge. */}
      <Path
        d="M42 90 L16 139 L16 146 L42 149 Z"
        fill={ART.cream}
        stroke={ART.line}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
      <Path
        d="M58 90 L84 139 L84 146 L58 149 Z"
        fill={ART.cream}
        stroke={ART.line}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
      <Path d="M42 90 L16 139 L19.5 140 L42 98 Z" fill={ART.teal} />
      <Path d="M58 90 L84 139 L80.5 140 L58 98 Z" fill={ART.teal} />
      {/* Elevon lines and the little panel marks along the trailing edge. */}
      <Line x1={18} y1={144} x2={41} y2={146.5} stroke={ART.line} strokeOpacity={0.45} strokeWidth={0.8} />
      <Line x1={82} y1={144} x2={59} y2={146.5} stroke={ART.line} strokeOpacity={0.45} strokeWidth={0.8} />
      <Rect x={24} y={135} width={7} height={1.6} rx={0.8} fill={ART.line} opacity={0.6} />
      <Rect x={69} y={135} width={7} height={1.6} rx={0.8} fill={ART.line} opacity={0.6} />

      {/* The fuselage, nose to tail. */}
      <Path
        d="M50 44 C55.5 44 58.5 54 59 66 L60 120 L60 151 L40 151 L40 120 L41 66 C41.5 54 44.5 44 50 44 Z"
        fill={ART.cream}
        stroke={ART.line}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
      <Rect x={55.5} y={66} width={3} height={84} rx={1.2} fill={ART.shade} opacity={0.22} />
      {/* The teal nose cap and the cockpit's dark band of windows. */}
      <Path
        d="M50 44 C54 44 56.6 49.5 57.6 56 L42.4 56 C43.4 49.5 46 44 50 44 Z"
        fill={ART.teal}
        stroke={ART.line}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
      <Path d="M43.4 59 Q50 55.8 56.6 59 L56 63.2 Q50 61 44 63.2 Z" fill={ART.line} />
      <Rect x={46.2} y={67} width={2.2} height={2.2} rx={1.1} fill={ART.line} opacity={0.7} />
      <Rect x={51.6} y={67} width={2.2} height={2.2} rx={1.1} fill={ART.line} opacity={0.7} />
      <Line x1={50} y1={74} x2={50} y2={128} stroke={ART.line} strokeOpacity={0.25} strokeWidth={0.8} />

      {/* Two pods either side of the tail, and the fin between them. */}
      <Rect x={41.5} y={139} width={6.5} height={13} rx={3} fill={ART.cream} stroke={ART.line} strokeWidth={1.2} />
      <Rect x={52} y={139} width={6.5} height={13} rx={3} fill={ART.cream} stroke={ART.line} strokeWidth={1.2} />
      <Path
        d="M48.6 152 L48.6 126 L50 116 L51.4 126 L51.4 152 Z"
        fill={ART.orange}
        stroke={ART.line}
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      {/* The three main engine bells. */}
      {[44.5, 50, 55.5].map((x) => (
        <Path key={x} d={`M${x - 2} 151 L${x + 2} 151 L${x + 2.8} 157 L${x - 2.8} 157 Z`} fill={ART.tealDark} />
      ))}
    </Svg>
  );
}

/**
 * One engine's flame: orange outside, yellow, then a cream core, as the
 * board draws it. Hangs from its top edge, which is where it is scaled from.
 */
export function FlameArt({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 20 60" preserveAspectRatio="none">
      <Path d="M1 0 L19 0 C21 16 16 36 10 60 C4 36 -1 16 1 0 Z" fill={ART.orange} />
      <Path d="M3.5 0 L16.5 0 C17.5 13 14.5 30 10 48 C5.5 30 2.5 13 3.5 0 Z" fill={ART.yellow} />
      <Path d="M6.5 0 L13.5 0 C14 10 12.5 20 10 32 C7.5 20 6 10 6.5 0 Z" fill={ART.cream} />
    </Svg>
  );
}

/**
 * The exhaust billowing from the pad: rust behind, orange, then yellow, with
 * cream catching the light -- three layers of rounded puffs, the board's
 * launch clouds.
 */
/**
 * The exhaust plume a rocket leaves behind it: cream smoke thickest at the
 * pad and thinning to nothing at the rocket, so a tall trail reads as smoke
 * rather than as a pillar. Fills its parent, which the climb stretches, so
 * the fade always ends at the rocket. `id` names the gradient, which on the web is global to the page,
 * so every plume on a screen needs its own.
 */
export function PlumeArt({ id }: { id: string }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 20 100" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={ART.cream} stopOpacity={0} />
          <Stop offset="0.55" stopColor={ART.cream} stopOpacity={0.12} />
          <Stop offset="1" stopColor={ART.cream} stopOpacity={0.34} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={20} height={100} rx={10} ry={6} fill={`url(#${id})`} />
    </Svg>
  );
}

export function CloudsArt({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 200 60" preserveAspectRatio="none">
      <G>
        {[
          [14, 40, 22],
          [44, 30, 22],
          [156, 30, 22],
          [186, 40, 22],
        ].map(([cx, cy, r]) => (
          <Circle key={`r${cx}`} cx={cx} cy={cy} r={r} fill={ART.rust} />
        ))}
        {[
          [6, 50, 20],
          [32, 42, 20],
          [60, 48, 18],
          [140, 48, 18],
          [168, 42, 20],
          [194, 50, 20],
        ].map(([cx, cy, r]) => (
          <Circle key={`o${cx}`} cx={cx} cy={cy} r={r} fill={ART.orange} />
        ))}
        {[
          [24, 58, 16],
          [52, 56, 16],
          [80, 58, 16],
          [100, 52, 18],
          [120, 58, 16],
          [148, 56, 16],
          [176, 58, 16],
        ].map(([cx, cy, r]) => (
          <Circle key={`y${cx}`} cx={cx} cy={cy} r={r} fill={ART.yellow} />
        ))}
        {[
          [44, 50, 6],
          [96, 44, 7],
          [156, 50, 6],
        ].map(([cx, cy, r]) => (
          <Circle key={`c${cx}`} cx={cx} cy={cy} r={r} fill={ART.cream} opacity={0.85} />
        ))}
      </G>
    </Svg>
  );
}

/** A four-point sparkle, the board's star. */
export function StarArt({ size, color = ART.cream }: { size: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="-5 -5 10 10">
      <Path d="M0 -5 Q0.7 -0.7 5 0 Q0.7 0.7 0 5 Q-0.7 0.7 -5 0 Q-0.7 -0.7 0 -5 Z" fill={color} />
    </Svg>
  );
}

export type Roundel = 'bolt' | 'leaf' | 'sprout';

/**
 * The nutrient roundels that orbit the board's shuttle: a bolt on yellow, a
 * leaf on teal and a sprout on yellow. Props, never data -- the app tracks
 * no micronutrient, and nothing near one says it does.
 */
export function RoundelArt({ kind, size }: { kind: Roundel; size: number }) {
  const ground = kind === 'leaf' ? ART.teal : ART.yellow;
  return (
    <Svg width={size} height={size} viewBox="-10 -10 20 20">
      <Circle r={9} fill={ground} stroke={ART.line} strokeWidth={1} />
      {kind === 'bolt' && <Path d="M1.5 -6 L-4 1 L-0.5 1 L-1.5 6 L4 -1 L0.5 -1 Z" fill={ART.line} />}
      {kind === 'leaf' && (
        <G>
          <Path d="M-4 4 C-5 -2 0 -6 5 -5 C5 0 1 5 -4 4 Z" fill={ART.green} />
          <Path d="M-4 4 L3 -3" stroke={ART.teal} strokeWidth={0.9} />
        </G>
      )}
      {kind === 'sprout' && (
        <G>
          <Path d="M0 5 L0 -1" stroke={ART.rust} strokeWidth={1.2} strokeLinecap="round" />
          <Path d="M0 0 C-1 -4 -5 -5 -6 -3 C-5 0 -2 1 0 0 Z" fill={ART.orange} />
          <Path d="M0 -1 C1 -5 5 -6 6 -4 C5 -1 2 0 0 -1 Z" fill={ART.orange} />
        </G>
      )}
    </Svg>
  );
}

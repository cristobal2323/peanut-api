import React, { useEffect, useMemo } from "react";
import Svg, { Path } from "react-native-svg";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Stable numeric seed from any id, so each dog always gets the same print. */
export function seedFromId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
  return 1 + (h % 40) / 2;
}

type Ring = { d: string; length: number };

/** Nose-print contour rings: the brand motif. Deterministic per seed. */
function buildRings(seed: number, rings: number, size: number): Ring[] {
  const c = size / 2;
  const R = size * 0.36;
  const out: Ring[] = [];
  for (let k = 1; k <= rings; k++) {
    const r = (R * k) / rings;
    const pts: [number, number][] = [];
    for (let a = 0; a < 48; a++) {
      const t = (a / 48) * Math.PI * 2;
      const m =
        1 +
        0.07 * Math.cos(2 * t) -
        0.13 * Math.sin(t) +
        0.035 * Math.sin(3 * t + seed * k * 0.6) +
        0.02 * Math.sin(5 * t + seed * 1.7 + k);
      pts.push([c + Math.cos(t) * r * m * 1.12, c + Math.sin(t) * r * m + R * 0.06]);
    }
    let d = "";
    pts.forEach((p, i) => {
      const n = pts[(i + 1) % pts.length];
      const mx = ((p[0] + n[0]) / 2).toFixed(1);
      const my = ((p[1] + n[1]) / 2).toFixed(1);
      d += i ? `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mx} ${my}` : `M${mx} ${my}`;
    });
    out.push({ d: `${d}Z`, length: 2 * Math.PI * r * 1.2 });
  }
  out.push({ d: `M${c} ${c - R * 0.02}V${c + R * 0.92}`, length: R });
  return out;
}

const RingPath = ({
  ring,
  index,
  total,
  progress,
  color,
  strokeWidth,
}: {
  ring: Ring;
  index: number;
  total: number;
  progress: SharedValue<number>;
  color: string;
  strokeWidth: number;
}) => {
  const animatedProps = useAnimatedProps(() => {
    // Each ring draws over 45% of the timeline, staggered from the centre out.
    const start = (index / total) * 0.55;
    const local = Math.min(1, Math.max(0, (progress.value - start) / 0.45));
    return { strokeDashoffset: ring.length * (1 - local) };
  });
  return (
    <AnimatedPath
      d={ring.d}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      fill="none"
      strokeDasharray={[ring.length, ring.length]}
      animatedProps={animatedProps}
    />
  );
};

type Props = {
  seed: number;
  size: number;
  color: string;
  rings?: number;
  strokeWidth?: number;
  /** Draw the rings on when mounted (or when `drawKey` changes). */
  draw?: boolean;
  drawKey?: string | number;
  delay?: number;
};

export const NosePrint = ({
  seed,
  size,
  color,
  rings = 7,
  strokeWidth = 1.4,
  draw = true,
  drawKey,
  delay = 0,
}: Props) => {
  const reduced = useReducedMotion();
  const data = useMemo(() => buildRings(seed, rings, 120), [seed, rings]);
  const progress = useSharedValue(draw && !reduced ? 0 : 1);

  useEffect(() => {
    if (!draw || reduced) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withDelay(
      delay,
      withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) })
    );
  }, [draw, reduced, drawKey, delay, progress]);

  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessible={false}>
      {data.map((ring, i) => (
        <RingPath
          key={i}
          ring={ring}
          index={i}
          total={data.length}
          progress={progress}
          color={color}
          strokeWidth={(strokeWidth * 120) / size}
        />
      ))}
    </Svg>
  );
};

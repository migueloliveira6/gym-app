import { useWindowDimensions } from 'react-native';

/** Sizes of the bottom half of the workout. Small phones (e.g. 360 × 640) get tighter ones, so ✓ always fits. */
export function useWorkoutSizes() {
  const { height } = useWindowDimensions();
  const small = height < 740;
  return {
    /** Same height for sets and rest, so nothing jumps between them. */
    panel: small ? 304 : 368,
    number: small ? 54 : 68,
    check: small ? 80 : 96,
    ring: Math.min(256, Math.max(150, height * 0.3)),
  };
}

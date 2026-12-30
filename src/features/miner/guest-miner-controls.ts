export type GuestMinerControlAxis = 'horizontal' | 'vertical';
export type GuestMinerControlDirection = 'up' | 'right' | 'down' | 'left';

/** Slightly over the authored 260ms travel cycle so held controls remain fluid. */
export const GUEST_MINER_CONTINUOUS_MOVE_INTERVAL_MS = 280;
/** Drag controls retain at least half the keyboard's top speed. */
export const GUEST_MINER_MIN_HANDLE_SPEED_FACTOR = 0.5;

export function clampGuestMinerHandleOffset(offset: number, maxTravel: number): number {
  const safeOffset = Number.isFinite(offset) ? offset : 0;
  const safeTravel = Math.max(0, Number.isFinite(maxTravel) ? Math.abs(maxTravel) : 0);
  return Math.min(safeTravel, Math.max(-safeTravel, safeOffset));
}

export function getGuestMinerDragDirection(
  axis: GuestMinerControlAxis,
  offset: number,
  threshold = 8,
): GuestMinerControlDirection | null {
  const safeOffset = Number.isFinite(offset) ? offset : 0;
  const safeThreshold = Math.max(0, Number.isFinite(threshold) ? threshold : 8);
  if (Math.abs(safeOffset) < safeThreshold) return null;
  if (axis === 'horizontal') return safeOffset < 0 ? 'left' : 'right';
  return safeOffset < 0 ? 'up' : 'down';
}

/** Maps handle travel to 50–100% speed without changing the existing keyboard maximum. */
export function getGuestMinerHandleSpeedFactor(offset: number, maxTravel: number): number {
  const safeTravel = Math.max(1, Number.isFinite(maxTravel) ? Math.abs(maxTravel) : 1);
  const safeOffset = Number.isFinite(offset) ? Math.abs(offset) : 0;
  const progress = Math.min(1, Math.max(0, safeOffset / safeTravel));
  return GUEST_MINER_MIN_HANDLE_SPEED_FACTOR
    + progress * (1 - GUEST_MINER_MIN_HANDLE_SPEED_FACTOR);
}

/** Adds one movement tick to a fractional accumulator; 0.5 speed advances every two ticks. */
export function advanceGuestMinerMovementAccumulator(
  accumulator: number,
  speedFactor: number,
): { shouldMove: boolean; accumulator: number } {
  const safeAccumulator = Math.min(0.999999, Math.max(0, Number.isFinite(accumulator) ? accumulator : 0));
  const safeSpeed = Math.min(1, Math.max(GUEST_MINER_MIN_HANDLE_SPEED_FACTOR, Number.isFinite(speedFactor) ? speedFactor : 1));
  const total = safeAccumulator + safeSpeed;
  return total >= 1
    ? { shouldMove: true, accumulator: total - 1 }
    : { shouldMove: false, accumulator: total };
}
